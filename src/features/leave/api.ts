"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { api } from "@/lib/api/client";
import { LeaveStatus } from "@/lib/api/enums";
import type { Leave } from "@/lib/api/types";
import { qk } from "@/lib/query-keys";

/**
 * Leave (RES-05). Rules from the API (LeaveController / LeaveService):
 * - Anyone signed in can request leave, naming an approver (any active user but themselves). Only that
 *   person is notified and emailed; requests without one go to every HR user, PM and admin.
 * - The named approver can approve or reject, whatever their role. HR, PMs and admins can decide any
 *   request, and only they can list everyone's leave and delete (the `leave.manage` capability).
 * - New requests start as "Planned" (waiting for a decision).
 */
export type LeaveStatusName = keyof typeof LeaveStatus.def;
export type LeaveDecision = Exclude<LeaveStatusName, "Planned">;

const byStartDesc = (a: Leave, b: Leave) => b.startDate.localeCompare(a.startDate);

export function useLeave(userId: string) {
  return useQuery({
    queryKey: qk.leave(userId),
    queryFn: async ({ signal }) => (await api.get<Leave[]>(`leave/user/${userId}`, undefined, signal)).sort(byStartDesc),
    enabled: !!userId,
  });
}

/** Requests waiting for a decision, soonest first. Approvers only. */
export function usePendingLeave(enabled = true) {
  return useQuery({
    queryKey: qk.leavePending(),
    queryFn: async ({ signal }) =>
      (await api.get<Leave[]>("leave/pending", undefined, signal)).sort((a, b) => a.startDate.localeCompare(b.startDate)),
    enabled,
  });
}

const bySoonest = (a: Leave, b: Leave) => a.startDate.localeCompare(b.startDate);

/**
 * What the signed-in user should review. The server does the filtering:
 * - `pending/mine`: requests naming me as approver; Admin / HR get every pending request.
 * - `pending` (Admin, PM, HR): a PM gets requests that name nobody or name them.
 * The two are merged without duplicates.
 */
export function useLeaveToReview(canManage: boolean) {
  const mine = useQuery({
    queryKey: qk.leavePendingMine(),
    queryFn: ({ signal }) => api.get<Leave[]>("leave/pending/mine", undefined, signal),
  });
  const all = usePendingLeave(canManage);
  const data = useMemo(() => {
    if (!mine.data) return undefined;
    if (!canManage) return [...mine.data].sort(bySoonest);
    if (!all.data) return undefined;
    const ids = new Set(mine.data.map((l) => l.id));
    return [...mine.data, ...all.data.filter((l) => !ids.has(l.id))].sort(bySoonest);
  }, [mine.data, all.data, canManage]);
  return {
    data,
    isLoading: mine.isLoading || (canManage && all.isLoading),
    error: mine.error ?? (canManage ? all.error : null),
    refetch: () => Promise.all([mine.refetch(), canManage ? all.refetch() : null]),
  };
}

/**
 * Whether `me` may approve or reject this leave, mirroring the API: Admin and HR always; otherwise only
 * the named approver, or, when nobody is named, a project manager.
 */
export function canDecideLeave(leave: Pick<Leave, "approverId">, me: { id: string; role: string }): boolean {
  if (me.role === "Administrator" || me.role === "HR") return true;
  if (leave.approverId) return leave.approverId === me.id;
  return me.role === "ProjectManager";
}

/** Everyone's leave, optionally one status. Approvers only. */
export function useAllLeave(status: LeaveStatusName | "", enabled = true) {
  return useQuery({
    queryKey: qk.leaveList(status || "all"),
    queryFn: async ({ signal }) =>
      (
        await api.get<Leave[]>("leave", status ? { status: LeaveStatus.toNum(status) } : undefined, signal)
      ).sort(byStartDesc),
    enabled,
  });
}

function useInvalidateLeave() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: qk.leaveAll() });
    // Approving leave that covers today marks the person unavailable on their resource profile.
    void qc.invalidateQueries({ queryKey: qk.resources() });
    void qc.invalidateQueries({ queryKey: qk.notifications() });
  };
}

export function useRequestLeave() {
  const qc = useQueryClient();
  const invalidate = useInvalidateLeave();
  return useMutation({
    mutationFn: (v: {
      userId: string;
      startDate: string;
      endDate: string;
      message: string | null;
      /** The one person notified and asked to decide. */
      approverId: string;
      /** Saved to the requester's profile by the API; leave undefined to keep the current setting. */
      emailNotificationsEnabled?: boolean;
    }) =>
      api.post<Leave>("leave", {
        userId: v.userId,
        startDate: v.startDate,
        endDate: v.endDate,
        message: v.message,
        reason: v.message,
        approverId: v.approverId,
        emailNotificationsEnabled: v.emailNotificationsEnabled,
      }),
    onSuccess: (data, vars) => {
      invalidate();
      // The email setting lives on the user record.
      if (vars.emailNotificationsEnabled !== undefined) void qc.invalidateQueries({ queryKey: qk.users() });
      return data;
    },
  });
}

/** Approve, reject or cancel, with an optional reason the requester sees. */
export function useDecideLeave() {
  const invalidate = useInvalidateLeave();
  return useMutation({
    mutationFn: (v: { id: string; status: LeaveDecision; reason?: string | null }) =>
      api.patch<Leave>(`leave/${v.id}/status`, undefined, {
        status: LeaveStatus.toNum(v.status),
        reason: v.reason?.trim() || null,
      }),
    onSuccess: invalidate,
  });
}

export function useDeleteLeave() {
  const invalidate = useInvalidateLeave();
  return useMutation({
    mutationFn: (id: string) => api.delete(`leave/${id}`),
    onSuccess: invalidate,
  });
}

/** Calendar days covered, both ends included. */
export function leaveDays(l: Pick<Leave, "startDate" | "endDate">): number {
  const start = Date.parse(l.startDate.slice(0, 10));
  const end = Date.parse(l.endDate.slice(0, 10));
  if (Number.isNaN(start) || Number.isNaN(end)) return 0;
  return Math.max(1, Math.round((end - start) / 86_400_000) + 1);
}
