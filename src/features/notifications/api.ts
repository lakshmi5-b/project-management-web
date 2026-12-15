"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import type { AppNotification } from "@/lib/api/types";
import { qk } from "@/lib/query-keys";

/**
 * The backend records one notification row per channel (InApp, Email, Teams). Only InApp rows belong
 * in the bell; the others are delivery records.
 */
export function useNotifications() {
  return useQuery({
    queryKey: qk.notifications(),
    queryFn: async ({ signal }) => {
      const all = await api.get<AppNotification[]>("notifications", undefined, signal);
      return all
        .filter((n) => n.channel === "InApp")
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
    // Poll once a minute; TanStack pauses interval refetching while the tab is hidden.
    refetchInterval: 60_000,
  });
}

export function useMarkNotificationRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post(`notifications/${id}/read`),
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: qk.notifications() });
      const prev = qc.getQueryData<AppNotification[]>(qk.notifications());
      qc.setQueryData<AppNotification[]>(qk.notifications(), (old) =>
        old?.map((n) => (n.id === id ? { ...n, isRead: true } : n)),
      );
      return { prev };
    },
    onError: (_e, _id, ctx) => ctx?.prev && qc.setQueryData(qk.notifications(), ctx.prev),
  });
}

/** No bulk endpoint exists (A9), so mark each unread one individually. */
export function useMarkAllRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (ids: string[]) => {
      // Mark every one we can; one failure shouldn't stop the rest. Report the first failure once.
      const results = await Promise.allSettled(ids.map((id) => api.post(`notifications/${id}/read`)));
      const failed = results.find((r): r is PromiseRejectedResult => r.status === "rejected");
      if (failed) throw failed.reason;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: qk.notifications() }),
  });
}

const LEAVE_EVENTS: ReadonlySet<string> = new Set(["LeaveRequested", "LeaveApproved", "LeaveRejected"]);

/**
 * Where clicking a notification goes. The API sends: LeaveRequested (to the approver), LeaveApproved /
 * LeaveRejected (to the requester), ApprovalRequested, Mention (on a work item) and DocumentCheckedOut.
 */
export function notificationHref(n: AppNotification): string | null {
  // Leave lives on the Leave page: a new request opens the approver's queue, a decision the requester's own list.
  if (n.relatedEntityType === "Leave" || LEAVE_EVENTS.has(n.eventType)) {
    return n.eventType === "LeaveRequested" ? "/leave?tab=review" : "/leave?tab=mine";
  }
  if (!n.relatedEntityId) return null;
  switch (n.relatedEntityType) {
    case "WorkItem":
    case "Task":
      return `/items/${n.relatedEntityId}`;
    case "Project":
      return `/projects/${n.relatedEntityId}/summary`;
    case "Document":
      return `/documents`;
    case "Approval":
      return `/approvals`;
    default:
      return null;
  }
}
