import { NextResponse, type NextRequest } from "next/server";
import { isSameOriginRequest } from "@/server/same-origin";
import { clearSessionCookies } from "@/server/session";

/**
 * Sign out. Called by a normal form POST, so the browser does a full page load to /login. That
 * also throws away the client-side query cache and router cache of the signed-out user.
 *
 * POST only, with an Origin check, so another site can't sign people out with a link or image.
 * The API has no logout endpoint (JWTs are stateless), so the token itself stays valid on the
 * server until it expires; deleting the cookie is what ends the session in this app.
 */
export function POST(request: NextRequest) {
  if (!isSameOriginRequest(request.headers)) {
    return Response.json({ message: "Cross-origin request blocked." }, { status: 403 });
  }
  // 303 turns the POST into a GET of /login. Relative Location on purpose: behind Azure App Service
  // request.url carries the container's internal host (e.g. https://<container-id>:8080).
  const response = new NextResponse(null, { status: 303, headers: { Location: "/login", "Cache-Control": "no-store" } });
  clearSessionCookies(response.cookies);
  return response;
}
