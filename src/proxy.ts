import { NextResponse, type NextRequest } from "next/server";

/**
 * Optimistic auth gate: no session cookie → /login. This is only a fast redirect, not security.
 * The backend validates the JWT on every API call.
 */
const SESSION_COOKIE = "pmt_session";
const USER_COOKIE = "pmt_user";
const CHANGE_PASSWORD = "/change-password";

/** Reads the must-change flag from the display cookie. UI routing only: the API enforces it too. */
function mustChangePassword(request: NextRequest): boolean {
  const raw = request.cookies.get(USER_COOKIE)?.value;
  if (!raw) return false;
  try {
    const json = atob(raw.replace(/-/g, "+").replace(/_/g, "/"));
    return (JSON.parse(json) as { mustChangePassword?: boolean }).mustChangePassword === true;
  } catch {
    return false;
  }
}

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const hasSession = request.cookies.has(SESSION_COOKIE);
  const isLogin = pathname === "/login";

  // An administrator-set password must be replaced before anything else.
  if (hasSession && pathname !== CHANGE_PASSWORD && mustChangePassword(request)) {
    const url = new URL(CHANGE_PASSWORD, request.url);
    if (!isLogin && pathname !== "/") url.searchParams.set("next", pathname + search);
    return NextResponse.redirect(url);
  }

  if (!hasSession && !isLogin) {
    const url = new URL("/login", request.url);
    if (pathname !== "/") url.searchParams.set("next", pathname + search);
    return NextResponse.redirect(url);
  }
  if (hasSession && isLogin) {
    return NextResponse.redirect(new URL("/", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|brand|favicon.ico).*)"],
};
