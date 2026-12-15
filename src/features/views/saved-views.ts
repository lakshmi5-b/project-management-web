"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";

/**
 * Saved views: a named set of filters on a project's board, backlog or All work.
 * Stored in this browser for now (per signed-in user). A view is just the page plus its query string,
 * so the same view can also be shared as a link. Moving storage to the API later only changes this file.
 */

export type ViewPage = "board" | "backlog" | "items";

export interface SavedView {
  id: string;
  userId: string;
  projectId: string;
  page: ViewPage;
  name: string;
  /** Query string without "?", keys sorted, panel state removed. */
  query: string;
  createdAt: string;
}

const KEY = "pmt.savedViews.v1";
const EVENT = "pmt:saved-views";
const PAGES: ViewPage[] = ["board", "backlog", "items"];
/** Panel and paging state that shouldn't be part of a view. */
const IGNORED = new Set(["item"]);

export const PAGE_LABEL: Record<ViewPage, string> = { board: "Board", backlog: "Backlog", items: "All work" };

function read(): SavedView[] {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as SavedView[]) : [];
  } catch {
    return [];
  }
}

function write(views: SavedView[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(views));
  } catch {
    // Storage blocked or full: the change just won't persist.
  }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(notify: () => void) {
  window.addEventListener("storage", notify);
  window.addEventListener(EVENT, notify);
  return () => {
    window.removeEventListener("storage", notify);
    window.removeEventListener(EVENT, notify);
  };
}

/** All of this user's saved views. */
export function useSavedViews(userId: string): SavedView[] {
  const raw = useSyncExternalStore(subscribe, () => localStorage.getItem(KEY), () => null);
  return useMemo(() => {
    if (!raw) return [];
    try {
      return (JSON.parse(raw) as SavedView[]).filter((v) => v.userId === userId);
    } catch {
      return [];
    }
  }, [raw, userId]);
}

export function useSavedViewActions() {
  const save = useCallback((v: Omit<SavedView, "id" | "createdAt">): SavedView => {
    const view: SavedView = { ...v, id: crypto.randomUUID(), createdAt: new Date().toISOString() };
    write([...read(), view]);
    return view;
  }, []);
  const rename = useCallback((id: string, name: string) => {
    write(read().map((v) => (v.id === id ? { ...v, name } : v)));
  }, []);
  const remove = useCallback((id: string) => {
    write(read().filter((v) => v.id !== id));
  }, []);
  /** Puts a deleted view back (for Undo). */
  const restore = useCallback((view: SavedView) => {
    write([...read().filter((v) => v.id !== view.id), view]);
  }, []);
  return { save, rename, remove, restore };
}

/** Normalised query for comparing and storing: sorted keys, panel state dropped. */
export function viewQuery(params: URLSearchParams | string): string {
  const p = new URLSearchParams(params);
  const entries = [...p.entries()].filter(([k, v]) => !IGNORED.has(k) && v !== "").sort(([a], [b]) => a.localeCompare(b));
  return new URLSearchParams(entries).toString();
}

export function viewHref(v: Pick<SavedView, "projectId" | "page" | "query">): string {
  return `/projects/${v.projectId}/${v.page}${v.query ? `?${v.query}` : ""}`;
}

/** The project and page a pathname belongs to, when it's one that supports views. */
export function viewPageOf(pathname: string): { projectId: string; page: ViewPage } | null {
  const m = /^\/projects\/([0-9a-f-]{36})\/([a-z]+)\/?$/i.exec(pathname);
  if (!m || !PAGES.includes(m[2] as ViewPage)) return null;
  return { projectId: m[1], page: m[2] as ViewPage };
}
