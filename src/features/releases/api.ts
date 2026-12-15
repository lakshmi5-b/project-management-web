"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import type { Release } from "@/lib/api/types";
import { qk } from "@/lib/query-keys";

export function useReleases(projectId: string) {
  return useQuery({
    queryKey: qk.releases(projectId),
    queryFn: async ({ signal }) => {
      const list = await api.get<Release[]>(`releases/project/${projectId}`, undefined, signal);
      return [...list].sort((a, b) => a.releaseDate.localeCompare(b.releaseDate));
    },
    enabled: !!projectId,
  });
}

export function useCreateRelease(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { version: string; releaseDate: string }) => api.post<Release>("releases", { projectId, ...v }),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.releases(projectId) }),
  });
}
