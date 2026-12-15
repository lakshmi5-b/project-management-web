"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import type { Resource } from "@/lib/api/types";
import { qk } from "@/lib/query-keys";

export function useResources() {
  return useQuery({
    queryKey: qk.resources(),
    queryFn: async ({ signal }) =>
      (await api.get<Resource[]>("resources", undefined, signal)).sort((a, b) => a.fullName.localeCompare(b.fullName)),
  });
}

/** RES-02: allocate a person to a project for a share of their time. */
export function useAllocate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { projectId: string; resourceProfileId: string; allocationPercentage: number; startDate: string; endDate: string | null }) =>
      api.post<Resource>("resources/allocate", v),
    onSuccess: (_d, v) => {
      qc.invalidateQueries({ queryKey: qk.resources() });
      qc.invalidateQueries({ queryKey: qk.projectDashboard(v.projectId) });
    },
  });
}

