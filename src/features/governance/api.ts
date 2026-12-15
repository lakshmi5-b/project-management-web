"use client";

import { useMutation, useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { ChangeRequestStatus, IssueSeverity, IssueStatus, RiskLevel, RiskStatus } from "@/lib/api/enums";
import type { ChangeRequest, ChangeRequestTemplate, Issue, Risk } from "@/lib/api/types";
import { qk } from "@/lib/query-keys";

type RiskStatusName = keyof typeof RiskStatus.def;
type IssueStatusName = keyof typeof IssueStatus.def;
type CrStatusName = keyof typeof ChangeRequestStatus.def;

/** Codes such as RSK-3 / ISS-12 / CR-4: newest (highest number) first. */
function byCodeDesc<T>(code: (x: T) => string) {
  const n = (x: T) => Number(/(\d+)$/.exec(code(x))?.[1] ?? 0);
  return (a: T, b: T) => n(b) - n(a);
}

/** Optimistically replaces one row in a cached list, rolling back if the request fails. */
function optimisticRow<T extends { id: string }>(qc: ReturnType<typeof useQueryClient>, key: QueryKey, id: string, patch: Partial<T>) {
  const previous = qc.getQueryData<T[]>(key);
  qc.setQueryData<T[]>(key, (list) => list?.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  return () => qc.setQueryData(key, previous);
}

/* ---------------------------------- Risks ---------------------------------- */

export function useRisks(projectId: string) {
  return useQuery({
    queryKey: qk.risks(projectId),
    queryFn: async ({ signal }) =>
      (await api.get<Risk[]>(`risks/project/${projectId}`, undefined, signal)).sort(byCodeDesc((r) => r.riskCode)),
  });
}

export function useCreateRisk(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { description: string; impact: keyof typeof RiskLevel.def; probability: keyof typeof RiskLevel.def; mitigation: string | null }) =>
      api.post<Risk>("risks", {
        projectId,
        description: v.description,
        impact: RiskLevel.toNum(v.impact),
        probability: RiskLevel.toNum(v.probability),
        mitigation: v.mitigation,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.risks(projectId) });
      qc.invalidateQueries({ queryKey: qk.projectDashboard(projectId) });
    },
  });
}

export function useRiskStatus(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: RiskStatusName }) =>
      api.patch<Risk>(`risks/${id}/status`, { status: RiskStatus.toNum(status) }),
    onMutate: ({ id, status }) => ({ rollback: optimisticRow<Risk>(qc, qk.risks(projectId), id, { status }) }),
    onError: (_e, _v, ctx) => ctx?.rollback(),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: qk.risks(projectId) });
      qc.invalidateQueries({ queryKey: qk.projectDashboard(projectId) });
    },
  });
}

/** Impact × probability score, 1–9. Used for the heat grid and sorting (RSK-01). */
export function riskScore(r: Pick<Risk, "impact" | "probability">) {
  const n = (v: string) => (v in RiskLevel.def ? RiskLevel.toNum(v as keyof typeof RiskLevel.def) : 1);
  return n(r.impact) * n(r.probability);
}

/* ---------------------------------- Issues --------------------------------- */

export function useIssues(projectId: string) {
  return useQuery({
    queryKey: qk.issues(projectId),
    queryFn: async ({ signal }) =>
      (await api.get<Issue[]>(`issues/project/${projectId}`, undefined, signal)).sort(byCodeDesc((i) => i.issueCode)),
  });
}

export function useCreateIssue(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { description: string; ownerId: string | null; severity: keyof typeof IssueSeverity.def; dueDate: string | null }) =>
      api.post<Issue>("issues", {
        projectId,
        description: v.description,
        ownerId: v.ownerId,
        severity: IssueSeverity.toNum(v.severity),
        dueDate: v.dueDate,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.issues(projectId) });
      qc.invalidateQueries({ queryKey: qk.projectDashboard(projectId) });
    },
  });
}

export function useIssueStatus(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status, resolution }: { id: string; status: IssueStatusName; resolution?: string | null }) =>
      api.patch<Issue>(`issues/${id}/status`, { status: IssueStatus.toNum(status), resolution: resolution || undefined }),
    onMutate: ({ id, status, resolution }) => ({
      rollback: optimisticRow<Issue>(qc, qk.issues(projectId), id, resolution ? { status, resolution } : { status }),
    }),
    onError: (_e, _v, ctx) => ctx?.rollback(),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: qk.issues(projectId) });
      qc.invalidateQueries({ queryKey: qk.projectDashboard(projectId) });
    },
  });
}

/* ----------------------------- Change requests ----------------------------- */

export function useChangeRequests(projectId: string) {
  return useQuery({
    queryKey: qk.changeRequests(projectId),
    queryFn: async ({ signal }) =>
      (await api.get<ChangeRequest[]>(`changerequests/project/${projectId}`, undefined, signal)).sort(byCodeDesc((c) => c.changeCode)),
  });
}

export function useCreateChangeRequest(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: {
      requestor: string;
      description: string;
      impact: string | null;
      costImpact: number;
      scheduleImpactDays: number;
      templateId: string | null;
    }) => api.post<ChangeRequest>("changerequests", { projectId, ...v }),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.changeRequests(projectId) }),
  });
}

export function useChangeRequestStatus(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: CrStatusName }) =>
      api.patch<ChangeRequest>(`changerequests/${id}/approval`, { status: ChangeRequestStatus.toNum(status) }),
    onMutate: ({ id, status }) => ({
      rollback: optimisticRow<ChangeRequest>(qc, qk.changeRequests(projectId), id, { approvalStatus: status }),
    }),
    onError: (_e, _v, ctx) => ctx?.rollback(),
    onSettled: () => qc.invalidateQueries({ queryKey: qk.changeRequests(projectId) }),
  });
}

export function useCrTemplates() {
  return useQuery({
    queryKey: qk.crTemplates(),
    queryFn: ({ signal }) => api.get<ChangeRequestTemplate[]>("changerequests/templates", undefined, signal),
    staleTime: 5 * 60_000,
  });
}

export function useSaveCrTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { name: string; descriptionTemplate: string | null; impactTemplate: string | null }) =>
      api.post<ChangeRequestTemplate>("changerequests/templates", v),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.crTemplates() }),
  });
}
