import { NextResponse } from "next/server";
import { clearSessionCookies } from "@/server/session";

/**
 * Clears the session cookies and sends the user to /login. Used when the shell finds an unusable
 * session (for example a stale user cookie next to a still-present token), which would otherwise
 * bounce between / and /login because the proxy only checks that the token cookie exists.
 */
export function GET() {
  // Relative Location on purpose: behind Azure App Service request.url carries the container's
  // internal host (e.g. https://<container-id>:8080), which the browser can't reach.
  const response = new NextResponse(null, { status: 307, headers: { Location: "/login?expired=1" } });
  clearSessionCookies(response.cookies);
  return response;
}
