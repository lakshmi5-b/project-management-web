"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import type { PlanningPokerSession, Sprint, SprintCharts, WorkItem } from "@/lib/api/types";
import { qk } from "@/lib/query-keys";

export function useSprints(projectId: string) {
  return useQuery({
    queryKey: qk.sprints(projectId),
    queryFn: async ({ signal }) => {
      const list = await api.get<Sprint[]>(`sprints/project/${projectId}`, undefined, signal);
      return [...list].sort((a, b) => a.startDate.localeCompare(b.startDate));
    },
    enabled: !!projectId,
  });
}

export interface SprintFormValues {
  name: string;
  goal: string | null;
  startDate: string;
  endDate: string;
  capacityHours: number;
}

export function useCreateSprint(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: SprintFormValues) => api.post<Sprint>("sprints", { projectId, ...v }),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.sprints(projectId) }),
  });
}

export function useSprintCharts(sprintId: string | null) {
  return useQuery({
    queryKey: qk.sprintCharts(sprintId ?? ""),
    queryFn: ({ signal }) => api.get<SprintCharts>(`dashboards/sprint/${sprintId}/charts`, undefined, signal),
    enabled: !!sprintId,
  });
}

/** SPR-06: move an item into a sprint, or back to the backlog (sprintId = null). Optimistic. */
const ASSIGN_SPRINT = ["backlog", "assignSprint"] as const;

export function useAssignToSprint(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: ASSIGN_SPRINT,
    mutationFn: ({ workItemId, sprintId }: { workItemId: string; sprintId: string | null }) =>
      api.post("backlog/assign-sprint", { workItemId, sprintId }),
    onMutate: async ({ workItemId, sprintId }) => {
      await qc.cancelQueries({ queryKey: qk.workItems(projectId) });
      // Remember only this item's sprint, so a failure can't undo other items moved at the same time.
      const prevSprintId = qc.getQueryData<WorkItem[]>(qk.workItems(projectId))?.find((w) => w.id === workItemId)?.sprintId;
      qc.setQueryData<WorkItem[]>(qk.workItems(projectId), (old) =>
        old?.map((w) => (w.id === workItemId ? { ...w, sprintId } : w)),
      );
      return { prevSprintId };
    },
    onError: (_e, { workItemId }, ctx) => {
      if (!ctx || ctx.prevSprintId === undefined) return;
      qc.setQueryData<WorkItem[]>(qk.workItems(projectId), (old) =>
        old?.map((w) => (w.id === workItemId ? { ...w, sprintId: ctx.prevSprintId ?? null } : w)),
      );
    },
    onSettled: (_d, _e, { workItemId }) => {
      qc.invalidateQueries({ queryKey: qk.sprints(projectId) });
      qc.invalidateQueries({ queryKey: qk.workItem(workItemId) });
      if (qc.isMutating({ mutationKey: ASSIGN_SPRINT }) <= 1) qc.invalidateQueries({ queryKey: qk.workItems(projectId) });
    },
  });
}

/**
 * SPR-06: the backend takes the full ordered list of IDs for the project and renumbers BacklogOrder.
 * The caller passes the complete new order; the list cache is reordered optimistically.
 */
export function useReorderBacklog(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    meta: { silent: true }, // the backlog reports failures itself (it knows whether the sprint move saved)
    mutationFn: (orderedIds: string[]) =>
      api.post("backlog/reorder", { projectId, orderedWorkItemIds: orderedIds }),
    onMutate: async (orderedIds) => {
      await qc.cancelQueries({ queryKey: qk.workItems(projectId) });
      const prev = qc.getQueryData<WorkItem[]>(qk.workItems(projectId));
      if (prev) {
        const rank = new Map(orderedIds.map((id, i) => [id, i]));
        qc.setQueryData<WorkItem[]>(
          qk.workItems(projectId),
          [...prev].sort((a, b) => (rank.get(a.id) ?? 1e9) - (rank.get(b.id) ?? 1e9)),
        );
      }
      return { prev };
    },
    onError: (_e, _v, ctx) => ctx?.prev && qc.setQueryData(qk.workItems(projectId), ctx.prev),
  });
}

/* ------------------------------ Planning poker ----------------------------- */
// The API has start / vote / reveal but no GET (A5), so session state lives in this browser only.

export function useStartPoker() {
  return useMutation({
    mutationFn: (v: { workItemId: string; sprintId: string }) =>
      api.post<PlanningPokerSession>("backlog/planning-poker", v),
  });
}

export function useVotePoker() {
  return useMutation({
    mutationFn: ({ sessionId, points }: { sessionId: string; points: number }) =>
      api.post<PlanningPokerSession>(`backlog/planning-poker/${sessionId}/vote`, { points }),
  });
}

export function useRevealPoker(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (sessionId: string) => api.post<PlanningPokerSession>(`backlog/planning-poker/${sessionId}/reveal`),
    onSuccess: (s) => {
      qc.invalidateQueries({ queryKey: qk.workItems(projectId) });
      qc.invalidateQueries({ queryKey: qk.workItem(s.workItemId) });
    },
  });
}

export type SprintPhase = "active" | "future" | "closed";

/**
 * The API never moves a sprint out of "Planned" (there is no start/complete endpoint), so the
 * phase falls back to the sprint's dates: running today → active, ended → closed.
 * A server status of Active/Completed always wins when it is set.
 */
export function sprintPhase(s: Sprint, today = new Date().toISOString().slice(0, 10)): SprintPhase {
  if (s.status === "Completed") return "closed";
  if (s.status === "Active") return "active";
  if (s.endDate.slice(0, 10) < today) return "closed";
  if (s.startDate.slice(0, 10) <= today) return "active";
  return "future";
}

/** The sprint a board or summary should show by default. */
export function currentSprint(sprints: Sprint[] | undefined): Sprint | undefined {
  return sprints?.find((s) => s.status === "Active") ?? sprints?.find((s) => sprintPhase(s) === "active");
}

export const SPRINT_PHASE_LABEL: Record<SprintPhase, string> = { active: "Active", future: "Future", closed: "Closed" };
