import "server-only";
import { io } from "next/cache";
import { cookies } from "next/headers";
import type { RoleName } from "@/lib/api/enums";

/**
 * Session storage.
 *
 * - `pmt_session` holds the backend JWT. httpOnly, so client JS (and any XSS) can't read it.
 * - `pmt_user` holds display info from the login response (name, role, expiry). Also httpOnly.
 *
 * Neither cookie is used for security decisions on this server. The backend validates the JWT
 * signature on every call. `pmt_user` only drives what the UI shows; tampering with it changes
 * nothing the API allows.
 */

export const SESSION_COOKIE = "pmt_session";
export const USER_COOKIE = "pmt_user";

export interface SessionUser {
  id: string;
  userName: string;
  fullName: string;
  role: RoleName;
  expiresAt: string;
  /** Administrator-set password: the user must choose their own before using the app. */
  mustChangePassword?: boolean;
}

export function apiBaseUrl(): string {
  // PMS_API_URL is the documented name (CLAUDE.md); PMT_API_URL is accepted from earlier setups.
  const url = process.env.PMS_API_URL ?? process.env.PMT_API_URL;
  if (!url) throw new Error("PMS_API_URL is not set. Copy .env.example to .env.local.");
  return url.replace(/\/+$/, "");
}

export function cookieOptions(expiresAt: Date) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    expires: expiresAt,
  };
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  const raw = store.get(USER_COOKIE)?.value;
  if (!token || !raw) return null;
  let user: SessionUser;
  try {
    user = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as SessionUser;
  } catch {
    return null;
  }
  // The expiry check needs the time of this request, not of the prerender (Cache Components).
  // Kept outside the try so Next.js can suspend here without the catch swallowing it.
  await io();
  if (!(new Date(user.expiresAt).getTime() > Date.now())) return null;
  return user;
}

export function encodeUser(user: SessionUser): string {
  return Buffer.from(JSON.stringify(user), "utf8").toString("base64url");
}

/**
 * The Azure app sleeps when idle and its first request can take over a minute, so upstream calls
 * get a generous timeout instead of hanging until the browser gives up.
 */
export const UPSTREAM_TIMEOUT_MS = 90_000;

export function isTimeout(err: unknown): boolean {
  return err instanceof DOMException && (err.name === "TimeoutError" || err.name === "AbortError");
}

/** Expires both session cookies, with the same attributes they were set with (a Secure cookie can't be cleared by a plain one). */
export function clearSessionCookies(cookies: { set: (name: string, value: string, options: ReturnType<typeof cookieOptions>) => unknown }) {
  const expired = cookieOptions(new Date(0));
  cookies.set(SESSION_COOKIE, "", expired);
  cookies.set(USER_COOKIE, "", expired);
}
