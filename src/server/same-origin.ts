/**
 * CSRF check for state-changing requests to our route handlers (on top of SameSite=Lax cookies).
 *
 * 1. `Sec-Fetch-Site`, sent by every current browser and not settable by page script: only
 *    "same-origin" passes.
 * 2. Older browsers: `Origin` must match the host the browser actually used. That is the `Host` (or
 *    `X-Forwarded-Host`) header, never `request.url`: behind Azure App Service the standalone server
 *    sees its container name there (e.g. https://29998b5bea2a:8080), not the public domain.
 * 3. Neither header: not a browser cross-site request (browsers always send Origin on cross-origin
 *    writes), so it passes; the backend still authenticates the token.
 */
export function isSameOriginRequest(headers: Headers): boolean {
  const site = headers.get("sec-fetch-site");
  if (site) return site === "same-origin";

  const origin = headers.get("origin");
  if (!origin) return true;

  const host = (headers.get("x-forwarded-host") ?? headers.get("host"))?.split(",")[0].trim().toLowerCase();
  if (!host || origin === "null") return false;
  try {
    return new URL(origin).host.toLowerCase() === host;
  } catch {
    return false;
  }
}
