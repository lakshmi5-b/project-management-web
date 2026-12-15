/**
 * Only allow same-site relative redirects after login (no //evil.com, no absolute URLs).
 * Backslashes and control characters are refused outright: browsers turn `\` into `/` and drop
 * tabs and newlines, so `/\t/evil.com` would otherwise become `//evil.com`.
 */
export function safeNext(next: string | undefined): string {
  if (!next || !next.startsWith("/") || /[\\\u0000-\u001f\u007f]/.test(next)) return "/";
  const base = "https://pmt.invalid"; // placeholder origin for parsing only; never requested
  try {
    const url = new URL(next, base);
    if (url.origin !== base) return "/";
    return url.pathname + url.search + url.hash;
  } catch {
    return "/";
  }
}
