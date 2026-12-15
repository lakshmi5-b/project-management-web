import { NextResponse, type NextRequest } from "next/server";
import { isSameOriginRequest } from "@/server/same-origin";
import { SESSION_COOKIE, UPSTREAM_TIMEOUT_MS, apiBaseUrl, clearSessionCookies, isTimeout } from "@/server/session";

/**
 * Backend-for-frontend proxy: /api/pms/<path> → PMS_API_URL/api/<path>.
 *
 * - Adds `Authorization: Bearer <jwt>` from the httpOnly session cookie.
 * - Rejects cross-origin writes (CSRF defence on top of SameSite=Lax), see isSameOriginRequest.
 * - Caps request bodies, so one request can't make the server buffer an unbounded upload.
 * - Responses can't run as pages on this origin: an uploaded HTML or SVG file opened through a
 *   download link gets a sandboxing CSP and nosniff, so it can't script against the user's session.
 * - Never forwards to anything except the configured API host.
 * - Blocks /auth/* so the browser can't reach the anonymous register endpoint through us.
 *   Login goes through the server action in (auth)/login instead.
 * - On 401, clears the session cookies so the next page load lands on /login.
 */

const FORWARDED_RESPONSE_HEADERS = ["content-type", "content-disposition", "content-length", "cache-control"];
const SAFE_METHODS = new Set(["GET", "HEAD"]);

/** The backend accepts uploads up to 50 MB; allow for multipart overhead, refuse anything bigger. */
const MAX_BODY_BYTES = 52 * 1024 * 1024;

function tooLarge() {
  return Response.json({ message: "That file is too large. The limit is 50 MB." }, { status: 413 });
}

/** Path segments that could escape /api or reach the anonymous auth endpoints. */
const BAD_SEGMENTS = new Set(["", ".", ".."]);

function invalidPath(segments: string[]): boolean {
  if (segments.length === 0) return true;
  if (segments[0].toLowerCase() === "auth") return true;
  return segments.some((segment) => BAD_SEGMENTS.has(segment) || /[/\\]/.test(segment));
}

/** The checks that need no upstream call. Returns an error response, or null to go ahead. */
function rejectRequest(request: NextRequest, path: string[], token: string | undefined): Response | null {
  if (invalidPath(path)) return Response.json({ message: "Not found." }, { status: 404 });
  if (!SAFE_METHODS.has(request.method) && !isSameOriginRequest(request.headers)) {
    return Response.json({ message: "Cross-origin request blocked." }, { status: 403 });
  }
  if (!token) return Response.json({ message: "Not signed in." }, { status: 401 });
  // An honest oversized upload is refused before anything is read.
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) return tooLarge();
  return null;
}

/**
 * Buffers the body (avoids streaming-duplex quirks between runtimes), within MAX_BODY_BYTES.
 * Content-Length was checked already; the buffered size is checked too because that header is
 * optional and client-controlled. Returns null when the body is too large.
 */
async function readBody(request: NextRequest): Promise<ArrayBuffer | undefined | null> {
  if (SAFE_METHODS.has(request.method)) return undefined;
  const body = await request.arrayBuffer();
  return body.byteLength > MAX_BODY_BYTES ? null : body;
}

function upstreamFailure(err: unknown): Response {
  if (isTimeout(err)) {
    return Response.json({ message: "The PMT server took too long to answer. Try again." }, { status: 504 });
  }
  return Response.json({ message: "Can't reach the PMT server. Check that the API is running." }, { status: 502 });
}

/** Shows up in Azure Log stream. Host and path only: no query string, no token. */
function logFailure(method: string, target: string, upstream: Response) {
  if (upstream.status < 400) return;
  const sent = new URL(target);
  const final = new URL(upstream.url);
  const redirect = upstream.redirected ? ` (redirected to ${final.host}${final.pathname})` : "";
  console.warn(`[pms-proxy] ${method} ${sent.host}${sent.pathname} -> ${upstream.status}${redirect}`);
}

/** Keeps the API's filename; only `inline` (or no disposition at all) becomes `attachment`. */
function attachmentDisposition(disposition: string | null): string {
  if (!disposition) return "attachment";
  return disposition.replace(/^\s*inline/i, "attachment");
}

function responseHeadersFor(upstream: Response): Headers {
  const headers = new Headers();
  for (const name of FORWARDED_RESPONSE_HEADERS) {
    const value = upstream.headers.get(name);
    if (value) headers.set(name, value);
  }
  headers.set("X-Pms-Upstream-Status", String(upstream.status));
  // API data is per user: never let a shared cache keep it unless the API says otherwise.
  if (!headers.has("cache-control")) headers.set("Cache-Control", "private, no-store");
  // Downloads come back from this origin. Whatever type the uploader claimed, the browser must not
  // sniff it into HTML or run it as a page with access to the session.
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Content-Security-Policy", "default-src 'none'; sandbox");
  const type = headers.get("content-type");
  const disposition = headers.get("content-disposition");
  const isData = !type || /json/i.test(type);
  const isAttachment = disposition !== null && /^\s*attachment/i.test(disposition);
  if (!isData && !isAttachment) headers.set("Content-Disposition", attachmentDisposition(disposition));
  return headers;
}

async function forward(request: NextRequest, ctx: RouteContext<"/api/pms/[...path]">) {
  const { path } = await ctx.params;
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const rejected = rejectRequest(request, path, token);
  if (rejected || !token) return rejected ?? Response.json({ message: "Not signed in." }, { status: 401 });

  const body = await readBody(request);
  if (body === null) return tooLarge();

  const target = `${apiBaseUrl()}/api/${path.map(encodeURIComponent).join("/")}${request.nextUrl.search}`;
  const headers = new Headers({ Authorization: `Bearer ${token}`, Accept: "application/json, */*" });
  const contentType = request.headers.get("content-type");
  if (contentType) headers.set("Content-Type", contentType);

  let upstream: Response;
  try {
    upstream = await fetch(target, {
      method: request.method,
      headers,
      body,
      cache: "no-store",
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
  } catch (err) {
    return upstreamFailure(err);
  }

  logFailure(request.method, target, upstream);
  const response = new NextResponse(upstream.body, { status: upstream.status, headers: responseHeadersFor(upstream) });
  if (upstream.status === 401) clearSessionCookies(response.cookies);
  return response;
}

export const GET = forward;
export const POST = forward;
export const PUT = forward;
export const PATCH = forward;
export const DELETE = forward;
