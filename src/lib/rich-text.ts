import DOMPurify from "dompurify";

/**
 * Rich text is stored as a small subset of HTML in the API's existing text fields (work item
 * description, comment text). Older values are plain text, so everything here accepts both.
 *
 * Stored HTML is never trusted: anything could have been posted to the API directly. It is rendered
 * only through `sanitizeHtml`, which keeps the tags the editor can produce and drops everything else.
 */

const HTML_TAG = /<\/?(p|br|ul|ol|li|strong|b|em|i|s|u|h[1-6]|blockquote|pre|code|span|a|hr)(\s[^>]*)?\/?>/i;

export function isHtml(text: string | null | undefined): boolean {
  return !!text && HTML_TAG.test(text);
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** HTML for the editor or renderer: stored HTML as is, plain text as one paragraph per line. */
export function toHtml(text: string | null | undefined): string {
  if (!text) return "";
  if (isHtml(text)) return text;
  return text
    .split(/\r?\n/)
    .map((line) => `<p>${escapeHtml(line)}</p>`)
    .join("");
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", apos: "'", nbsp: " " };

/**
 * Text only, for places that show a one-line preview (activity feed, notifications, search, tables).
 * Works on the server too, and is safe to render as a React text node.
 */
export function toPlainText(text: string | null | undefined): string {
  if (!text) return "";
  if (!isHtml(text)) return text;
  return text
    .replace(/<\/(p|h[1-6]|li|blockquote|pre)>|<br\s*\/?>|<hr\s*\/?>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&(amp|lt|gt|quot|#39|apos|nbsp);/g, (_, name: string) => ENTITIES[name])
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function isEmptyRichText(text: string | null | undefined): boolean {
  return toPlainText(text).trim() === "";
}

/** User ids of the @mentions in editor HTML (`<span data-type="mention" data-id="…">`). */
export function mentionIds(html: string | null | undefined): string[] {
  if (!html) return [];
  const ids = new Set<string>();
  for (const tag of html.match(/<span\b[^>]*>/gi) ?? []) {
    if (!/data-type="mention"/i.test(tag)) continue;
    const id = /data-id="([^"]+)"/i.exec(tag)?.[1];
    if (id) ids.add(id);
  }
  return [...ids];
}

const ALLOWED_TAGS = ["p", "br", "strong", "b", "em", "i", "s", "u", "h1", "h2", "h3", "ul", "ol", "li", "blockquote", "pre", "code", "span", "a", "hr"];
const ALLOWED_ATTR = ["href", "target", "rel", "data-type", "data-id", "data-label", "start"];

let hooked = false;

/**
 * Browser only (DOMPurify needs a DOM; without one it returns its input untouched, so callers must not
 * render the result on the server). Returns null when no DOM is available.
 */
export function sanitizeHtml(html: string): string | null {
  if (typeof window === "undefined" || !DOMPurify.isSupported) return null;
  if (!hooked) {
    hooked = true;
    DOMPurify.addHook("afterSanitizeAttributes", (node) => {
      if (node.tagName === "A") {
        node.setAttribute("target", "_blank");
        node.setAttribute("rel", "noopener noreferrer nofollow");
      }
      // Only mention chips may carry data attributes; classes are applied by our CSS, never stored.
      if (node.tagName === "SPAN" && node.getAttribute("data-type") !== "mention") {
        node.removeAttribute("data-type");
        node.removeAttribute("data-id");
        node.removeAttribute("data-label");
      }
    });
  }
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    ALLOW_DATA_ATTR: false,
    ALLOWED_URI_REGEXP: /^(?:https?:|mailto:)/i,
    // DOMPurify checks every attribute value against the URI rule above unless told it isn't a URI.
    ADD_URI_SAFE_ATTR: ["data-type", "data-id", "data-label", "start"],
  });
}
