"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import {
  SESSION_COOKIE,
  UPSTREAM_TIMEOUT_MS,
  USER_COOKIE,
  apiBaseUrl,
  cookieOptions,
  encodeUser,
  isTimeout,
  type SessionUser,
} from "@/server/session";
import type { RoleName } from "@/lib/api/enums";
import { safeNext } from "./safe-next";

const loginSchema = z.object({
  userName: z.string().trim().min(1, "Enter your username"),
  password: z.string().min(1, "Enter your password"),
  next: z.string().optional(),
});

export interface LoginState {
  error?: string;
  fieldErrors?: { userName?: string; password?: string };
  userName?: string;
}

interface LoginResponse {
  token: string;
  expiresAt: string;
  userId: string;
  userName: string;
  fullName: string;
  role: RoleName;
  mustChangePassword?: boolean;
}

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = loginSchema.safeParse({
    userName: formData.get("userName"),
    password: formData.get("password"),
    next: formData.get("next") ?? undefined,
  });
  if (!parsed.success) {
    const errors = z.flattenError(parsed.error).fieldErrors;
    return {
      fieldErrors: { userName: errors.userName?.[0], password: errors.password?.[0] },
      userName: String(formData.get("userName") ?? ""),
    };
  }

  const { userName, password, next } = parsed.data;
  let res: Response;
  try {
    res = await fetch(`${apiBaseUrl()}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userName, password }),
      cache: "no-store",
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
  } catch (err) {
    if (isTimeout(err)) {
      return { error: "The PMT server is still starting up. Wait a few seconds and sign in again.", userName };
    }
    return { error: "Can't reach the PMT server. Check your connection and that the API is running.", userName };
  }

  if (res.status === 401) return { error: "Incorrect username or password, or this account has been deactivated.", userName };
  if (res.status === 400) return { error: "Enter your username and password.", userName };
  if (res.status === 423) return { error: "Too many wrong passwords. This account is locked for 15 minutes; try again later or ask an administrator to reset it.", userName };
  if (res.status === 429) return { error: "Too many sign-in attempts from this computer. Wait a minute and try again.", userName };
  if (res.status >= 500) return { error: "The PMT server had a problem signing you in. Try again in a moment.", userName };
  if (!res.ok) return { error: `Sign-in failed (HTTP ${res.status}). Try again.`, userName };

  const data = (await res.json()) as LoginResponse;
  if (!data.token || !data.expiresAt) {
    return { error: "The PMT server sent an unexpected sign-in response.", userName };
  }
  await storeSession(data);

  // A temporary password from an administrator only gets you as far as choosing your own.
  if (data.mustChangePassword) redirect(`/change-password?next=${encodeURIComponent(safeNext(next))}`);
  redirect(safeNext(next));
}

async function storeSession(data: LoginResponse) {
  const expires = new Date(data.expiresAt);
  const user: SessionUser = {
    id: data.userId,
    userName: data.userName,
    fullName: data.fullName,
    role: data.role,
    expiresAt: data.expiresAt,
    mustChangePassword: data.mustChangePassword || undefined,
  };
  const store = await cookies();
  store.set(SESSION_COOKIE, data.token, cookieOptions(expires));
  store.set(USER_COOKIE, encodeUser(user), cookieOptions(expires));
}

const MIN_PASSWORD = 8;

const changeSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password"),
    newPassword: z.string().min(MIN_PASSWORD, `Use at least ${MIN_PASSWORD} characters`),
    confirmPassword: z.string(),
    next: z.string().optional(),
  })
  .refine((v) => v.newPassword === v.confirmPassword, { path: ["confirmPassword"], message: "The passwords don't match" })
  .refine((v) => v.newPassword !== v.currentPassword, { path: ["newPassword"], message: "Choose a password different from the current one" });

export interface ChangePasswordState {
  error?: string;
  fieldErrors?: { currentPassword?: string; newPassword?: string; confirmPassword?: string };
}

export async function changePassword(_prev: ChangePasswordState, formData: FormData): Promise<ChangePasswordState> {
  const parsed = changeSchema.safeParse({
    currentPassword: formData.get("currentPassword"),
    newPassword: formData.get("newPassword"),
    confirmPassword: formData.get("confirmPassword"),
    next: formData.get("next") ?? undefined,
  });
  if (!parsed.success) {
    const e = z.flattenError(parsed.error).fieldErrors;
    return { fieldErrors: { currentPassword: e.currentPassword?.[0], newPassword: e.newPassword?.[0], confirmPassword: e.confirmPassword?.[0] } };
  }

  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) redirect("/login?expired=1");

  let res: Response;
  try {
    res = await fetch(`${apiBaseUrl()}/api/auth/change-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ currentPassword: parsed.data.currentPassword, newPassword: parsed.data.newPassword }),
      cache: "no-store",
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
  } catch (err) {
    return { error: isTimeout(err) ? "The PMT server took too long to answer. Try again." : "Can't reach the PMT server. Try again." };
  }

  if (res.status === 401) redirect("/login?expired=1");
  if (res.status === 429) return { error: "Too many attempts. Wait a minute and try again." };
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { message?: string; code?: string };
    if (body.code === "wrong_current_password") return { fieldErrors: { currentPassword: "That isn't your current password." } };
    return { error: body.message ?? `Couldn't change the password (HTTP ${res.status}).` };
  }

  // The API answers with a fresh token that no longer carries the must-change flag.
  await storeSession((await res.json()) as LoginResponse);
  redirect(safeNext(parsed.data.next));
}

