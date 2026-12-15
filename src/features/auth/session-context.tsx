"use client";

import { createContext, use, type ReactNode } from "react";
import type { RoleName } from "@/lib/api/enums";
import { roleCan, type Capability } from "@/lib/auth/capabilities";

export interface ClientSession {
  id: string;
  userName: string;
  fullName: string;
  role: RoleName;
  expiresAt: string;
}

const SessionContext = createContext<ClientSession | null>(null);

export function SessionProvider({ user, children }: { user: ClientSession; children: ReactNode }) {
  return <SessionContext value={user}>{children}</SessionContext>;
}

export function useSession(): ClientSession {
  const session = use(SessionContext);
  if (!session) throw new Error("useSession must be used inside <SessionProvider>");
  return session;
}

export function useCan(cap: Capability): boolean {
  return roleCan(useSession().role, cap);
}

/** Renders children only when the current role has the capability (presentation only). */
export function Can({ cap, children, fallback = null }: { cap: Capability; children: ReactNode; fallback?: ReactNode }) {
  return useCan(cap) ? <>{children}</> : <>{fallback}</>;
}
