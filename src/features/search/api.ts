"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { api } from "@/lib/api/client";
import type { SearchResult } from "@/lib/api/types";
import { qk } from "@/lib/query-keys";

export function useDebouncedValue<T>(value: T, delay = 250): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

export function useGlobalSearch(query: string) {
  const q = query.trim();
  return useQuery({
    queryKey: qk.search(q),
    queryFn: ({ signal }) => api.get<SearchResult[]>("search", { q }, signal),
    enabled: q.length >= 2,
    placeholderData: keepPreviousData,
    staleTime: 15_000,
  });
}

/** Where a search hit opens. Risks and issues have no single-record endpoint, so they open the results page. */
export function searchResultHref(r: SearchResult): string {
  switch (r.entityType) {
    case "Project":
      return `/projects/${r.entityId}/summary`;
    case "Task":
      return `/items/${r.entityId}`;
    case "Document":
      return `/documents?q=${encodeURIComponent(r.title)}`;
    case "Employee":
      return `/resources?user=${r.entityId}`;
    default:
      return `/search?q=${encodeURIComponent(r.title)}`;
  }
}

export const SEARCH_GROUPS: { type: string; label: string }[] = [
  { type: "Project", label: "Projects" },
  { type: "Task", label: "Work items" },
  { type: "Document", label: "Documents" },
  { type: "Risk", label: "Risks" },
  { type: "Issue", label: "Issues" },
  { type: "Employee", label: "People" },
];
