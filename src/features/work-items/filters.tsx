"use client";

import { Command } from "cmdk";
import { Check, ChevronDown, Search, Users, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { UserAvatar } from "@/components/shared/indicators";
import { Input } from "@/components/ui/form-controls";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/overlays";
import { ViewsMenu } from "@/features/views/views-menu";
import type { WorkItem } from "@/lib/api/types";
import { useUrlState } from "@/lib/use-url-state";
import { cn, parseTags } from "@/lib/utils";

export interface ItemFilters {
  q: string;
  assignees: string[];
  type: string;
  label: string;
  mine: boolean;
}

/** Query-string updates for a filter change. Empty values remove the key, so links stay short. */
export function filterParams(p: Partial<ItemFilters>): Record<string, string | null> {
  const out: Record<string, string | null> = {};
  if (p.q !== undefined) out.q = p.q.trim() ? p.q : null;
  if (p.assignees !== undefined) out.assignee = p.assignees.length ? p.assignees.join(",") : null;
  if (p.type !== undefined) out.type = p.type || null;
  if (p.label !== undefined) out.label = p.label || null;
  if (p.mine !== undefined) out.mine = p.mine ? "1" : null;
  return out;
}

/**
 * Quick filters live in the page address (q, assignee, mine, type, label), so any filtered board,
 * backlog or list can be shared as a link or saved as a view.
 */
export function useItemFilters(): [ItemFilters, (patch: Partial<ItemFilters>) => void] {
  const url = useUrlState();
  const q = url.get("q");
  const assignee = url.get("assignee");
  const type = url.get("type");
  const label = url.get("label");
  const mine = url.get("mine") === "1";
  const filters = useMemo<ItemFilters>(
    () => ({ q, assignees: assignee ? assignee.split(",") : [], type, label, mine }),
    [q, assignee, type, label, mine],
  );
  const { set } = url;
  const update = useCallback((patch: Partial<ItemFilters>) => set(filterParams(patch)), [set]);
  return [filters, update];
}

export function applyFilters(items: WorkItem[], f: ItemFilters, myId: string): WorkItem[] {
  const q = f.q.trim().toLowerCase();
  return items.filter(
    (w) =>
      (!q || w.title.toLowerCase().includes(q) || w.taskCode.toLowerCase().includes(q)) &&
      (f.assignees.length === 0 ||
        f.assignees.includes(w.assigneeId ?? "none")) &&
      (!f.type || w.itemType === f.type) &&
      (!f.label || parseTags(w.tags).includes(f.label)) &&
      (!f.mine || w.assigneeId === myId),
  );
}

/** Search box, assignee filter and "only my issues": the quick-filter bar above boards and lists. */
export function QuickFilters({
  items,
  filters,
  onChange,
  children,
}: {
  items: WorkItem[];
  filters: ItemFilters;
  onChange: (patch: Partial<ItemFilters>) => void;
  children?: React.ReactNode;
}) {
  const active = !!(filters.q || filters.assignees.length || filters.type || filters.label || filters.mine);

  return (
    <div className="flex flex-wrap items-center gap-3">
      <SearchBox value={filters.q} onChange={(q) => onChange({ q })} />
      <AssigneeFilter items={items} selected={filters.assignees} onChange={(assignees) => onChange({ assignees })} />
      <button
        type="button"
        aria-pressed={filters.mine}
        onClick={() => onChange({ mine: !filters.mine })}
        className={cn(
          "h-8 rounded-md px-2.5 text-[13px] font-medium",
          filters.mine ? "bg-brand-50 text-brand-700" : "text-slate-700 hover:bg-slate-100",
        )}
      >
        Only my issues
      </button>
      {children}
      <ViewsMenu />
      {active && (
        <button
          type="button"
          onClick={() => onChange({ q: "", assignees: [], type: "", label: "", mine: false })}
          className="flex h-8 items-center gap-1 rounded-md px-2 text-[13px] text-slate-600 hover:bg-slate-100"
        >
          <X className="size-3.5" aria-hidden /> Clear filters
        </button>
      )}
    </div>
  );
}

/**
 * Search box that types locally and writes to the filter (and the page address) after a short pause,
 * so fast typing never loses characters. Follows outside changes, e.g. "Clear filters".
 */
function SearchBox({ value, onChange }: { value: string; onChange: (q: string) => void }) {
  const [text, setText] = useState(value);
  const [synced, setSynced] = useState(value);
  if (value !== synced) {
    // The filter changed from outside (cleared, or a saved view opened): show it.
    setSynced(value);
    setText(value);
  }
  useEffect(() => {
    if (text === value) return;
    const t = setTimeout(() => onChange(text), 250);
    return () => clearTimeout(t);
  }, [text, value, onChange]);
  return (
    <div className="relative w-56">
      <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden />
      <Input
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Search this view"
        aria-label="Search work items"
        className="pl-8"
      />
    </div>
  );
}

/**
 * Assignee filter as one button with a searchable, multi-select list. Scales to any team size,
 * unlike a row of avatars. Each person shows how many items in this view are theirs.
 */
function AssigneeFilter({
  items,
  selected,
  onChange,
}: {
  items: WorkItem[];
  selected: string[];
  onChange: (ids: string[]) => void;
}) {
  const people = useMemo(() => {
    const map = new Map<string, { id: string; name: string; count: number }>();
    for (const w of items) {
      const id = w.assigneeId ?? "none";
      const name = w.assigneeId ? (w.assigneeName ?? "Unknown") : "Unassigned";
      const p = map.get(id) ?? { id, name, count: 0 };
      p.count++;
      map.set(id, p);
    }
    return [...map.values()].sort((a, b) => (a.id === "none" ? 1 : b.id === "none" ? -1 : a.name.localeCompare(b.name)));
  }, [items]);
  const nameOf = (id: string) => people.find((p) => p.id === id)?.name ?? "Unknown";
  const toggle = (id: string) => onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);
  const first = selected[0];

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            "flex h-8 items-center gap-1.5 rounded-control border px-2.5 text-[13px]",
            selected.length ? "border-brand-blue bg-brand-50 text-brand-700" : "border-slate-300 bg-surface text-slate-700 hover:border-slate-400",
          )}
          aria-label={selected.length ? `Assignee filter: ${selected.map(nameOf).join(", ")}` : "Filter by assignee"}
        >
          {first ? (
            <>
              <UserAvatar name={first === "none" ? null : nameOf(first)} id={first} size="xs" />
              <span className="max-w-32 truncate">{nameOf(first)}</span>
              {selected.length > 1 && <span className="font-medium">+{selected.length - 1}</span>}
            </>
          ) : (
            <>
              <Users className="size-4 text-slate-500" aria-hidden /> Assignee
            </>
          )}
          <ChevronDown className="size-3.5 opacity-60" aria-hidden />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 p-0">
        <Command loop>
          {people.length > 6 && (
            <Command.Input
              placeholder="Search people"
              className="h-9 w-full border-b border-line bg-transparent px-3 text-[13px] outline-none placeholder:text-slate-400"
            />
          )}
          <Command.List className="max-h-72 overflow-y-auto p-1">
            <Command.Empty className="px-3 py-4 text-center text-[13px] text-slate-500">No one matches</Command.Empty>
            {people.map((p) => {
              const on = selected.includes(p.id);
              return (
                <Command.Item
                  key={p.id}
                  value={`${p.name} ${p.id}`}
                  onSelect={() => toggle(p.id)}
                  className="flex cursor-default select-none items-center gap-2 rounded px-2 py-1.5 text-[13px] text-slate-800 outline-none data-[selected=true]:bg-canvas"
                  aria-checked={on}
                  role="menuitemcheckbox"
                >
                  <span
                    className={cn(
                      "grid size-4 shrink-0 place-items-center rounded-[3px] border",
                      on ? "border-brand-blue bg-brand-blue text-white" : "border-slate-300 bg-surface",
                    )}
                    aria-hidden
                  >
                    {on && <Check className="size-3" strokeWidth={3} />}
                  </span>
                  <UserAvatar name={p.id === "none" ? null : p.name} id={p.id} size="xs" />
                  <span className="min-w-0 flex-1 truncate">{p.name}</span>
                  <span className="text-[12px] tabular-nums text-slate-500">{p.count}</span>
                </Command.Item>
              );
            })}
          </Command.List>
          {selected.length > 0 && (
            <div className="border-t border-line p-1">
              <button
                type="button"
                onClick={() => onChange([])}
                className="w-full rounded px-2 py-1.5 text-left text-[13px] text-brand-blue hover:bg-canvas"
              >
                Clear assignee filter
              </button>
            </div>
          )}
        </Command>
      </PopoverContent>
    </Popover>
  );
}
