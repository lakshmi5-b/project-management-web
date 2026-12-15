"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { api } from "@/lib/api/client";
import { UserRole, type EnumName } from "@/lib/api/enums";
import type { User } from "@/lib/api/types";
import { qk } from "@/lib/query-keys";

export function useUsers() {
  return useQuery({
    queryKey: qk.users(),
    queryFn: ({ signal }) => api.get<User[]>("users", undefined, signal),
    staleTime: 5 * 60_000,
  });
}

/**
 * Most DTOs return only user IDs (authorId, ownerId, createdById...). This resolves them to users
 * from the cached /users list.
 */
export function useUserMap() {
  const { data } = useUsers();
  return useMemo(() => {
    const map = new Map<string, User>();
    for (const u of data ?? []) map.set(u.id, u);
    return map;
  }, [data]);
}

export function useActiveUsers() {
  const { data, ...rest } = useUsers();
  const active = useMemo(
    () => (data ?? []).filter((u) => u.isActive).sort((a, b) => a.fullName.localeCompare(b.fullName)),
    [data],
  );
  return { data: active, ...rest };
}

export type RoleName = EnumName<typeof UserRole>;

export interface UserFormValues {
  fullName: string;
  email: string;
  role: RoleName;
}

/** ADM-01: POST /users (Administrator only). The account starts active. */
export function useCreateUser() {
  const qc = useQueryClient();
  return useMutation({
    meta: { silent: true }, // the dialog shows errors inline
    mutationFn: (v: UserFormValues & { userName: string; password: string }) =>
      api.post<User>("users", { userName: v.userName, email: v.email, password: v.password, fullName: v.fullName, role: UserRole.toNum(v.role) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.users() }),
  });
}

/**
 * ADM-01: PUT /users/{id}. Username can't change. The server refuses to take the Administrator role
 * from yourself or from the last active Administrator.
 */
export function useUpdateUser() {
  const qc = useQueryClient();
  return useMutation({
    meta: { silent: true }, // the dialog shows errors inline
    mutationFn: ({ id, values }: { id: string; values: UserFormValues }) =>
      api.put<User>(`users/${id}`, { email: values.email, fullName: values.fullName, role: UserRole.toNum(values.role) }),
    onSuccess: (user) => {
      qc.setQueryData<User[]>(qk.users(), (list) => list?.map((u) => (u.id === user.id ? user : u)));
      qc.invalidateQueries({ queryKey: qk.users() });
    },
  });
}

/** ADM-01: POST /users/{id}/reset-password. Sets a new password; the admin passes it on. */
export function useResetPassword() {
  return useMutation({
    meta: { silent: true }, // the dialog shows errors inline
    mutationFn: ({ id, password }: { id: string; password: string }) => api.post<void>(`users/${id}/reset-password`, { password }),
  });
}

export function useDeleteUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`users/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.users() }),
  });
}

/**
 * ADM-01: activate or deactivate an account (PATCH /users/{id}/status, Administrator only).
 * Inactive users can't sign in. The server refuses to deactivate your own account or the last
 * active Administrator and explains why in the error message.
 */
export function useSetUserStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) => api.patch<User>(`users/${id}/status`, undefined, { isActive }),
    onMutate: async ({ id, isActive }) => {
      await qc.cancelQueries({ queryKey: qk.users() });
      const prev = qc.getQueryData<User[]>(qk.users());
      qc.setQueryData<User[]>(qk.users(), (list) => list?.map((u) => (u.id === id ? { ...u, isActive } : u)));
      return { prev };
    },
    onError: (_e, _v, ctx) => ctx?.prev && qc.setQueryData(qk.users(), ctx.prev),
    onSettled: () => qc.invalidateQueries({ queryKey: qk.users() }),
  });
}
