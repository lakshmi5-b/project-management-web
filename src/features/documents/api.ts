"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { DocumentCategory } from "@/lib/api/enums";
import type { ProjectDocument } from "@/lib/api/types";

export type DocCategoryName = keyof typeof DocumentCategory.def;
export interface DocFilters {
  projectId?: string;
  q?: string;
  category?: string;
}

const docsKey = (f: DocFilters) => ["documents", f] as const;

/** DOC-05 search. The server filters by project, name and category. */
export function useDocuments(filters: DocFilters) {
  return useQuery({
    queryKey: docsKey(filters),
    queryFn: ({ signal }) =>
      api.get<ProjectDocument[]>(
        "documents",
        {
          projectId: filters.projectId || undefined,
          q: filters.q || undefined,
          category: filters.category ? DocumentCategory.toNum(filters.category as DocCategoryName) : undefined,
        },
        signal,
      ),
    placeholderData: keepPreviousData,
  });
}

function useInvalidateDocs() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ["documents"] });
}

/** DOC-01: upload a file into the project library (50 MB limit on the server). */
export function useUploadDocument() {
  const invalidate = useInvalidateDocs();
  return useMutation({
    mutationFn: (v: { projectId: string; category: DocCategoryName; changeNotes: string | null; file: File }) => {
      const form = new FormData();
      form.set("projectId", v.projectId);
      form.set("category", String(DocumentCategory.toNum(v.category)));
      if (v.changeNotes) form.set("changeNotes", v.changeNotes);
      form.set("file", v.file);
      return api.upload<ProjectDocument>("documents/upload", form);
    },
    onSuccess: invalidate,
  });
}

/** DOC-03: lock the document for editing. The server answers 409 if someone else holds it. */
export function useCheckOut() {
  const invalidate = useInvalidateDocs();
  return useMutation({
    mutationFn: (id: string) => api.post<ProjectDocument>(`documents/${id}/checkout`),
    onSuccess: invalidate,
  });
}

/** DOC-02/03: check in a new file version and release the lock. */
export function useCheckInFile() {
  const invalidate = useInvalidateDocs();
  return useMutation({
    mutationFn: (v: { id: string; file: File; changeNotes: string | null }) => {
      const form = new FormData();
      form.set("file", v.file);
      if (v.changeNotes) form.set("changeNotes", v.changeNotes);
      return api.upload<ProjectDocument>(`documents/${v.id}/checkin-file`, form);
    },
    onSuccess: invalidate,
  });
}

export const MAX_UPLOAD_BYTES = 52_428_800;

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
