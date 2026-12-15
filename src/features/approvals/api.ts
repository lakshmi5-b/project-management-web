"use client";

import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { api } from "@/lib/api/client";
import { ApprovalArea, ApprovalStatus } from "@/lib/api/enums";
import type { Approval, Project } from "@/lib/api/types";
import { qk } from "@/lib/query-keys";

export function useApprovals(projectId: string) {
  return useQuery({
    queryKey: qk.approvals(projectId),
    queryFn: async ({ signal }) => {
      const list = await api.get<Approval[]>(`approvals/project/${projectId}`, undefined, signal);
      return [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
    enabled: !!projectId,
  });
}

/** No "my approvals" endpoint exists, so gather approvals from every project. */
export function useAllApprovals(projects: Project[] | undefined) {
  const results = useQueries({
    queries: (projects ?? []).map((p) => ({
      queryKey: qk.approvals(p.id),
      queryFn: async ({ signal }: { signal: AbortSignal }) => {
        const list = await api.get<Approval[]>(`approvals/project/${p.id}`, undefined, signal);
        return [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      },
    })),
  });
  const key = results.map((r) => r.dataUpdatedAt).join(",");
  const approvals = useMemo(
    () => results.flatMap((r) => r.data ?? []).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  );
  return { approvals, isLoading: results.some((r) => r.isLoading), error: results.find((r) => r.error)?.error ?? null };
}

export function useCreateApproval(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: {
      area: keyof typeof ApprovalArea.def;
      title: string;
      approverId: string;
      relatedEntityId?: string | null;
    }) =>
      api.post<Approval>("approvals", {
        projectId,
        area: ApprovalArea.toNum(v.area),
        title: v.title,
        approverId: v.approverId,
        relatedEntityId: v.relatedEntityId ?? null,
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.approvals(projectId) }),
  });
}

export function useDecideApproval(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status, comments }: { id: string; status: keyof typeof ApprovalStatus.def; comments?: string }) =>
      api.post<Approval>(`approvals/${id}/decide`, { status: ApprovalStatus.toNum(status), comments: comments || null }),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.approvals(projectId) }),
  });
}

/**
 * Workflow approval gate (TSK-07 / APR-02). The backend stores `requiresApproval` on transitions but
 * doesn't enforce it, so the UI does: a gated transition needs an Approved approval linked to the item.
 */
export function gateState(approvals: Approval[] | undefined, workItemId: string) {
  const linked = (approvals ?? []).filter((a) => a.relatedEntityId === workItemId);
  return {
    approved: linked.find((a) => a.status === "Approved") ?? null,
    pending: linked.find((a) => a.status === "Pending") ?? null,
    linked,
  };
}
