"use client";

import { useMutation, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { api } from "@/lib/api/client";

/**
 * DELETE `<resource>/<id>` and refresh the given queries. The API limits deletes to Administrator and
 * ProjectManager (leave also HR); a refusal (403) surfaces as the global mutation error toast.
 */
export function useDeleteRecord(resource: string, ...invalidate: QueryKey[]) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`${resource}/${id}`),
    onSuccess: () => {
      for (const queryKey of invalidate) qc.invalidateQueries({ queryKey });
    },
  });
}
