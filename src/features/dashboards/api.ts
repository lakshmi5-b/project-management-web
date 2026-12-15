"use client";

import { keepPreviousData, useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { api } from "@/lib/api/client";
import type {
  ActivityLog,
  Announcement,
  ExecutiveDashboard,
  Project,
  TeamDashboard,
  WorkItem,
} from "@/lib/api/types";
import { qk } from "@/lib/query-keys";

export function useTeamDashboard(userId: string) {
  return useQuery({
    queryKey: qk.teamDashboard(userId),
    queryFn: ({ signal }) => api.get<TeamDashboard>(`dashboards/team/${userId}`, undefined, signal),
  });
}

export function useExecutiveDashboard(enabled = true) {
  return useQuery({
    queryKey: qk.executiveDashboard(),
    queryFn: ({ signal }) => api.get<ExecutiveDashboard>("dashboards/executive", undefined, signal),
    enabled,
  });
}

export function useActivityFeed(projectId?: string, take = 30) {
  return useQuery({
    queryKey: [...qk.activity(projectId), take],
    queryFn: ({ signal }) =>
      api.get<ActivityLog[]>("collaboration/activity-feed", { projectId, take }, signal),
    // Keep the current list on screen while "load older" fetches a bigger page.
    placeholderData: keepPreviousData,
  });
}

export function useAnnouncements(projectId?: string) {
  return useQuery({
    queryKey: qk.announcements(projectId),
    queryFn: async ({ signal }) => {
      const list = await api.get<Announcement[]>("collaboration/announcements", { projectId }, signal);
      return [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
  });
}

export function useCreateAnnouncement() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { projectId: string | null; title: string; body: string }) =>
      api.post<Announcement>("collaboration/announcements", v),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["announcements"] }),
  });
}

/**
 * Work items across every visible project. There's no cross-project endpoint, so this fans out
 * one request per project; each result shares the per-project cache used by boards and backlogs.
 */
export function useAllWorkItems(projects: Project[] | undefined) {
  const results = useQueries({
    queries: (projects ?? []).map((p) => ({
      queryKey: qk.workItems(p.id),
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        api.get<WorkItem[]>(`workitems/project/${p.id}`, undefined, signal),
    })),
  });
  const isLoading = results.some((r) => r.isLoading);
  const error = results.find((r) => r.error)?.error ?? null;
  const dataKey = results.map((r) => r.dataUpdatedAt).join(",");
  const items = useMemo(
    () => results.flatMap((r) => r.data ?? []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dataKey],
  );
  return { items, isLoading, error, refetch: () => results.forEach((r) => r.refetch()) };
}
