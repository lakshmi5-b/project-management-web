import { describe, expect, it } from "vitest";
import { isEmptyRichText, isHtml, mentionIds, sanitizeHtml, toHtml, toPlainText } from "./rich-text";

describe("rich text helpers", () => {
  it("tells stored HTML from older plain text", () => {
    expect(isHtml("<p>Hello</p>")).toBe(true);
    expect(isHtml("a < b and c > d")).toBe(false);
    expect(isHtml("use List<string> here")).toBe(false);
    expect(isHtml(null)).toBe(false);
  });

  it("turns plain text into escaped paragraphs and leaves HTML alone", () => {
    expect(toHtml("one\n<script>x</script> & two")).toBe("<p>one</p><p>&lt;script&gt;x&lt;/script&gt; &amp; two</p>");
    expect(toHtml("<p>kept</p>")).toBe("<p>kept</p>");
    expect(toHtml(null)).toBe("");
  });

  it("makes one-line previews from HTML", () => {
    expect(toPlainText("<p>Fix <strong>login</strong> &amp; logout</p><ul><li><p>one</p></li><li><p>two</p></li></ul>")).toBe(
      "Fix login & logout\none\n\ntwo",
    );
    expect(toPlainText("plain <stays>")).toBe("plain <stays>");
  });

  it("knows when the editor is empty", () => {
    expect(isEmptyRichText("<p></p>")).toBe(true);
    expect(isEmptyRichText("<p> &nbsp; </p>")).toBe(true);
    expect(isEmptyRichText("<p>x</p>")).toBe(false);
    expect(isEmptyRichText("")).toBe(true);
  });

  it("reads mention ids once each", () => {
    const html =
      '<p><span data-type="mention" data-id="u1" data-label="A">@A</span> and <span class="mention" data-id="u2" data-type="mention">@B</span> ' +
      '<span data-type="mention" data-id="u1">@A</span> <span data-id="u9">no</span></p>';
    expect(mentionIds(html)).toEqual(["u1", "u2"]);
    expect(mentionIds(null)).toEqual([]);
  });

  it("strips scripts, handlers, styles and unsafe links", () => {
    const dirty =
      '<p onclick="steal()">Hi <img src=x onerror="steal()"><script>steal()</script>' +
      '<a href="javascript:steal()">bad</a> <a href="https://example.com">good</a> ' +
      '<span style="position:fixed" data-type="mention" data-id="u1">@A</span><iframe src="//evil"></iframe></p>';
    const clean = sanitizeHtml(dirty)!;
    expect(clean).not.toMatch(/onclick|onerror|<script|<img|<iframe|javascript:|style=/i);
    expect(clean).toContain('href="https://example.com"');
    expect(clean).toContain('rel="noopener noreferrer nofollow"');
    expect(clean).toContain('data-id="u1"');
  });
});
