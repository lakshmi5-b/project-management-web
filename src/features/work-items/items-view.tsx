"use client";

import { ChevronDown, ChevronRight, ListTree, Plus, Rows3 } from "lucide-react";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { DataTable } from "@/components/data-table/data-table";
import { PriorityIcon, TypeIcon, UserAvatar, WorkItemStatusBadge } from "@/components/shared/indicators";
import { PageHeader } from "@/components/shared/page";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/form-controls";
import { Can, useSession } from "@/features/auth/session-context";
import { useProject } from "@/features/projects/api";
import { useReleases } from "@/features/releases/api";
import { useSprints } from "@/features/sprints/api";
import { Icons } from "@/lib/ui/icons";
import { Priority, standardStatusOptions, WorkItemStatus, WorkItemType } from "@/lib/api/enums";
import type { WorkItem } from "@/lib/api/types";
import { formatShortDate, isOverdue } from "@/lib/format";
import { DONE_STATUSES } from "@/lib/ui/semantic";
import { useUrlState } from "@/lib/use-url-state";
import { cn } from "@/lib/utils";
import { useWorkItems } from "./api";
import { WorkItemBulkActions } from "./bulk-actions";
import { useCreateItem } from "./create-item-dialog";
import { applyFilters, filterParams, QuickFilters, useItemFilters } from "./filters";
import { useItemPanel } from "./item-panel";

type SortKey = "key" | "title" | "type" | "status" | "priority" | "assignee" | "due" | "points";

const statusRank = new Map(WorkItemStatus.names.map((s, i) => [s, i]));
const priorityRank = new Map(Priority.names.map((p, i) => [p, i]));
const typeRank = new Map(WorkItemType.names.map((t, i) => [t, i]));

/** Task codes look like "TSK-12": compare the number so TSK-9 sorts before TSK-10. */
function codeNumber(code: string) {
  const m = /(\d+)$/.exec(code);
  return m ? Number(m[1]) : 0;
}

function compare(a: WorkItem, b: WorkItem, key: SortKey): number {
  switch (key) {
    case "key":
      return codeNumber(a.taskCode) - codeNumber(b.taskCode);
    case "title":
      return a.title.localeCompare(b.title);
    case "type":
      return (typeRank.get(a.itemType) ?? 0) - (typeRank.get(b.itemType) ?? 0);
    case "status":
      return (statusRank.get(a.status) ?? 0) - (statusRank.get(b.status) ?? 0);
    case "priority":
      return (priorityRank.get(a.priority) ?? 0) - (priorityRank.get(b.priority) ?? 0);
    case "assignee":
      return (a.assigneeName ?? "~").localeCompare(b.assigneeName ?? "~");
    case "due":
      return (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999");
    case "points":
      return (a.storyPoints ?? -1) - (b.storyPoints ?? -1);
  }
}

/** TSK-01..10 "All work": every item in the project as a sortable list or the WBS tree. */
export function ItemsView() {
  const { projectId } = useParams<{ projectId: string }>();
  const { data: project } = useProject(projectId);
  const { data: items, isLoading, error, refetch } = useWorkItems(projectId);
  const { data: sprints } = useSprints(projectId);
  const { data: releases } = useReleases(projectId);
  const session = useSession();
  const { openCreate } = useCreateItem();
  const { open, current } = useItemPanel();
  const url = useUrlState();
  const [quick] = useItemFilters();
  const { q, assignees, mine, type } = quick;
  const status = url.get("status");
  const priority = url.get("priority");
  const sprint = url.get("sprint");
  const release = url.get("release");
  const showDone = url.get("done") !== "hide";
  const view = url.get("view") === "tree" ? "tree" : "list";
  const sortKey = (url.get("sort") || "key") as SortKey;
  const sortDir = url.get("dir") === "asc" ? 1 : -1;

  const filtered = useMemo(() => {
    const base = applyFilters(items ?? [], { q, assignees, type, label: "", mine }, session.id);
    return base.filter(
      (w) =>
        (!status || w.status === status) &&
        (!priority || w.priority === priority) &&
        (!sprint || (sprint === "none" ? !w.sprintId : w.sprintId === sprint)) &&
        (!release || w.releaseId === release) &&
        (showDone || !DONE_STATUSES.has(w.status)),
    );
  }, [items, q, assignees, type, mine, session.id, status, priority, sprint, release, showDone]);

  const anyFilter = !!(q || assignees.length || type || status || priority || sprint || release || mine || !showDone);

  const sprintName = useMemo(() => new Map((sprints ?? []).map((s) => [s.id, s.name])), [sprints]);
  const releaseName = useMemo(() => new Map((releases ?? []).map((r) => [r.id, r.version])), [releases]);
  const columns = useItemColumns(sprintName, releaseName);

  const emptyState = anyFilter ? (
    <EmptyState icon={Icons.search} title="No work items match these filters" description="Remove a filter or search for something else." />
  ) : (
    <EmptyState
      title="No work items yet"
      description="Start with an epic or a story. Everything you create shows up here."
      action={
        <Can cap="workitem.create">
          <Button variant="primary" onClick={() => openCreate({ projectId })}>
            Create work item
          </Button>
        </Can>
      }
    />
  );

  return (
    <div className="pb-10">
      <PageHeader
        crumbs={[{ label: "Projects", href: "/projects" }, { label: project?.name ?? "…" }]}
        title="All work"
        actions={
          <>
            <div className="flex rounded-md border border-slate-300 p-0.5" role="group" aria-label="View">
              <button
                type="button"
                aria-pressed={view === "list"}
                onClick={() => url.set({ view: null })}
                className={cn("flex h-7 items-center gap-1.5 rounded px-2 text-[13px]", view === "list" ? "bg-slate-100 font-medium text-slate-900" : "text-slate-600")}
              >
                <Rows3 className="size-4" aria-hidden /> List
              </button>
              <button
                type="button"
                aria-pressed={view === "tree"}
                onClick={() => url.set({ view: "tree" })}
                className={cn("flex h-7 items-center gap-1.5 rounded px-2 text-[13px]", view === "tree" ? "bg-slate-100 font-medium text-slate-900" : "text-slate-600")}
              >
                <ListTree className="size-4" aria-hidden /> Hierarchy
              </button>
            </div>
            <Can cap="workitem.create">
              <Button variant="primary" onClick={() => openCreate({ projectId })}>
                <Plus aria-hidden /> Create
              </Button>
            </Can>
          </>
        }
      />
      <div className="px-6 pb-3">
        <QuickFilters
          items={items ?? []}
          filters={quick}
          onChange={(p) =>
            // One address update: two in a row would each start from the old address and lose the first.
            url.set({
              ...filterParams(p),
              ...(p.type !== undefined ? { status: null, priority: null, sprint: null, release: null, done: null } : {}),
            })
          }
        >
          <FilterSelect label="Type" value={type} onChange={(v) => url.set({ type: v })} options={WorkItemType.options} />
          <FilterSelect label="Status" value={status} onChange={(v) => url.set({ status: v })} options={standardStatusOptions} />
          <FilterSelect label="Priority" value={priority} onChange={(v) => url.set({ priority: v })} options={Priority.options} />
          <FilterSelect
            label="Sprint"
            value={sprint}
            onChange={(v) => url.set({ sprint: v })}
            options={[{ value: "none", label: "No sprint" }, ...(sprints ?? []).map((s) => ({ value: s.id, label: s.name }))]}
          />
          <FilterSelect
            label="Release"
            value={release}
            onChange={(v) => url.set({ release: v })}
            options={(releases ?? []).map((r) => ({ value: r.id, label: r.version }))}
          />
          <label className="flex items-center gap-1.5 text-[13px] text-slate-700">
            <input type="checkbox" checked={!showDone} onChange={(e) => url.set({ done: e.target.checked ? "hide" : null })} className="size-3.5 accent-brand-blue" />
            Hide done
          </label>
        </QuickFilters>
      </div>

      <div className="mx-6">
        {error ? (
          <div className="rounded-card border border-line bg-surface">
            <ErrorState error={error} onRetry={() => refetch()} />
          </div>
        ) : isLoading ? (
          <div className="rounded-card border border-line bg-surface">
            <TableSkeleton rows={10} cols={6} />
          </div>
        ) : view === "tree" ? (
          <div className="overflow-hidden rounded-card border border-line bg-surface">
            {filtered.length === 0 ? (
              emptyState
            ) : (
              <TreeTable all={items ?? []} visible={new Set(filtered.map((w) => w.id))} onOpen={open} current={current} />
            )}
          </div>
        ) : (
          <DataTable
            tableId="work-items"
            label="Work items"
            data={filtered}
            columns={columns}
            getRowId={(w) => w.id}
            onRowClick={(w) => open(w.id)}
            activeRowId={current}
            sorting={[{ id: sortKey, desc: sortDir === -1 }]}
            onSortingChange={(s) => {
              const first = s[0];
              if (!first) url.set({ sort: null, dir: null });
              else url.set({ sort: first.id, dir: first.desc ? "desc" : "asc" });
            }}
            selectable
            bulkActions={(rows, clear) => <WorkItemBulkActions items={rows} projectId={projectId} onDone={clear} />}
            exportName={`${project?.name ?? "project"}-work-items`.replace(/\s+/g, "-").toLowerCase()}
            empty={emptyState}
            footer={
              <>
                {filtered.length} work item{filtered.length === 1 ? "" : "s"}
                {anyFilter && ` (filtered from ${items?.length ?? 0})`}. Shift-click to select a range.
              </>
            }
          />
        )}
      </div>
    </div>
  );
}

/** All work columns. Ids match the URL sort keys. */
function useItemColumns(sprintName: Map<string, string>, releaseName: Map<string, string>): ColumnDef<WorkItem, unknown>[] {
  return useMemo<ColumnDef<WorkItem, unknown>[]>(
    () => [
      {
        id: "type",
        header: "Type",
        size: 64,
        accessorFn: (w) => w.itemType,
        sortingFn: (a, b) => compare(a.original, b.original, "type"),
        cell: ({ row }) => <TypeIcon type={row.original.itemType} />,
        meta: { label: "Type", csv: (w) => WorkItemType.label(w.itemType) },
      },
      {
        id: "key",
        header: "Key",
        size: 104,
        accessorFn: (w) => w.taskCode,
        sortingFn: (a, b) => compare(a.original, b.original, "key"),
        cell: ({ row }) => <span className="font-medium tabular-nums text-slate-500">{row.original.taskCode}</span>,
        meta: { label: "Key" },
      },
      {
        id: "title",
        header: "Summary",
        size: 320,
        accessorFn: (w) => w.title,
        sortingFn: (a, b) => compare(a.original, b.original, "title"),
        // The row opens on click for mouse users; this button is the keyboard and screen-reader target.
        cell: ({ row }) => <OpenButton item={row.original} />,
        meta: { label: "Summary", grow: true },
      },
      {
        id: "status",
        header: "Status",
        size: 136,
        accessorFn: (w) => w.status,
        sortingFn: (a, b) => compare(a.original, b.original, "status"),
        cell: ({ row }) => <WorkItemStatusBadge status={row.original.status} />,
        meta: { label: "Status", csv: (w) => WorkItemStatus.label(w.status) },
      },
      {
        id: "priority",
        header: "Priority",
        size: 112,
        accessorFn: (w) => w.priority,
        sortingFn: (a, b) => compare(a.original, b.original, "priority"),
        cell: ({ row }) => (
          <span className="flex items-center gap-1.5 text-slate-700">
            <PriorityIcon priority={row.original.priority} /> {Priority.label(row.original.priority)}
          </span>
        ),
        meta: { label: "Priority", csv: (w) => Priority.label(w.priority) },
      },
      {
        id: "assignee",
        header: "Assignee",
        size: 184,
        accessorFn: (w) => w.assigneeName ?? "",
        sortingFn: (a, b) => compare(a.original, b.original, "assignee"),
        cell: ({ row }) => (
          <span className="flex items-center gap-2">
            <UserAvatar name={row.original.assigneeName} id={row.original.assigneeId} size="xs" />
            <span className={cn("truncate", !row.original.assigneeName && "text-slate-500")}>{row.original.assigneeName ?? "Unassigned"}</span>
          </span>
        ),
        meta: { label: "Assignee", csv: (w) => w.assigneeName ?? "" },
      },
      {
        id: "points",
        header: "Points",
        size: 80,
        accessorFn: (w) => w.storyPoints ?? null,
        sortingFn: (a, b) => compare(a.original, b.original, "points"),
        cell: ({ row }) => <span className="tabular-nums text-slate-700">{row.original.storyPoints ?? ""}</span>,
        meta: { label: "Story points", align: "right" },
      },
      {
        id: "due",
        header: "Due",
        size: 104,
        accessorFn: (w) => w.dueDate ?? "",
        sortingFn: (a, b) => compare(a.original, b.original, "due"),
        cell: ({ row }) => {
          const w = row.original;
          const late = !DONE_STATUSES.has(w.status) && isOverdue(w.dueDate);
          return <span className={cn("text-slate-700", late && "font-medium text-red-700")}>{formatShortDate(w.dueDate, "")}</span>;
        },
        meta: { label: "Due date", csv: (w) => w.dueDate?.slice(0, 10) ?? "" },
      },
      {
        id: "sprint",
        header: "Sprint",
        size: 140,
        accessorFn: (w) => (w.sprintId ? (sprintName.get(w.sprintId) ?? "") : ""),
        cell: ({ getValue }) => <span className="text-slate-700">{(getValue() as string) || "Backlog"}</span>,
        meta: { label: "Sprint", defaultHidden: true },
      },
      {
        id: "release",
        header: "Release",
        size: 120,
        accessorFn: (w) => (w.releaseId ? (releaseName.get(w.releaseId) ?? "") : ""),
        cell: ({ getValue }) => <span className="text-slate-700">{(getValue() as string) || ""}</span>,
        meta: { label: "Release", defaultHidden: true },
      },
      {
        id: "start",
        header: "Start",
        size: 104,
        accessorFn: (w) => w.startDate ?? "",
        cell: ({ row }) => <span className="text-slate-700">{formatShortDate(row.original.startDate, "")}</span>,
        meta: { label: "Start date", defaultHidden: true, csv: (w) => w.startDate?.slice(0, 10) ?? "" },
      },
      {
        id: "estimate",
        header: "Estimate",
        size: 96,
        accessorFn: (w) => w.estimatedHours ?? 0,
        cell: ({ row }) => <span className="tabular-nums text-slate-700">{row.original.estimatedHours ? `${row.original.estimatedHours} h` : ""}</span>,
        meta: { label: "Estimated hours", align: "right", defaultHidden: true },
      },
      {
        id: "logged",
        header: "Logged",
        size: 96,
        accessorFn: (w) => w.actualHours ?? 0,
        cell: ({ row }) => <span className="tabular-nums text-slate-700">{row.original.actualHours ? `${row.original.actualHours} h` : ""}</span>,
        meta: { label: "Logged hours", align: "right", defaultHidden: true },
      },
      {
        id: "tags",
        header: "Labels",
        size: 160,
        accessorFn: (w) => w.tags ?? "",
        cell: ({ getValue }) => <span className="text-slate-600">{getValue() as string}</span>,
        meta: { label: "Labels", defaultHidden: true },
      },
    ],
    [sprintName, releaseName],
  );
}

function OpenButton({ item }: { item: WorkItem }) {
  const { open } = useItemPanel();
  return (
    <button type="button" className="block w-full truncate text-left text-slate-900 hover:underline" onClick={() => open(item.id)}>
      {item.title}
    </button>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string | null) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <Select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value || null)}
      className={cn("h-8 w-auto min-w-28 text-[13px]", value && "border-brand-blue bg-brand-50 text-brand-700")}
    >
      <option value="">{label}: All</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </Select>
  );
}

function TreeTable({
  all,
  visible,
  onOpen,
  current,
}: {
  all: WorkItem[];
  visible: Set<string>;
  onOpen: (id: string) => void;
  current: string | null;
}) {
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const byId = useMemo(() => new Map(all.map((w) => [w.id, w])), [all]);

  const { shown, children } = useMemo(() => {
    const keep = new Set<string>();
    for (const id of visible) {
      let w = byId.get(id);
      while (w && !keep.has(w.id)) {
        keep.add(w.id);
        w = w.parentId ? byId.get(w.parentId) : undefined;
      }
    }
    const kids = new Map<string | null, WorkItem[]>();
    for (const w of all) {
      if (!keep.has(w.id)) continue;
      // An item whose parent is missing from the list is treated as a root.
      const parent = w.parentId && byId.has(w.parentId) ? w.parentId : null;
      kids.set(parent, [...(kids.get(parent) ?? []), w]);
    }
    return { shown: keep, children: kids };
  }, [all, visible, byId]);

  const rows: { item: WorkItem; depth: number }[] = [];
  const walk = (parent: string | null, depth: number) => {
    for (const w of children.get(parent) ?? []) {
      rows.push({ item: w, depth });
      if (!collapsed.has(w.id)) walk(w.id, depth + 1);
    }
  };
  walk(null, 0);

  const toggle = (id: string) =>
    setCollapsed((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  return (
    <ul role="tree" aria-label="Work breakdown" className="text-[13px]">
      {rows.map(({ item: w, depth }) => {
        const hasKids = (children.get(w.id)?.length ?? 0) > 0;
        const dim = shown.has(w.id) && !visible.has(w.id);
        return (
          <li
            key={w.id}
            role="treeitem"
            aria-level={depth + 1}
            aria-expanded={hasKids ? !collapsed.has(w.id) : undefined}
            aria-selected={current === w.id}
            className={cn("flex h-9 items-center gap-2 border-b border-slate-100 pr-3 last:border-b-0 hover:bg-slate-50", current === w.id && "bg-brand-50/60", dim && "opacity-60")}
            style={{ paddingLeft: 8 + depth * 22 }}
          >
            {hasKids ? (
              <button type="button" onClick={() => toggle(w.id)} className="rounded p-0.5 text-slate-500 hover:bg-slate-200" aria-label={collapsed.has(w.id) ? `Expand ${w.taskCode}` : `Collapse ${w.taskCode}`}>
                {collapsed.has(w.id) ? <ChevronRight className="size-4" /> : <ChevronDown className="size-4" />}
              </button>
            ) : (
              <span className="w-5" />
            )}
            <TypeIcon type={w.itemType} />
            <span className="w-20 shrink-0 font-medium tabular-nums text-xs text-slate-500">{w.taskCode}</span>
            <button type="button" onClick={() => onOpen(w.id)} className="min-w-0 flex-1 truncate text-left text-slate-900 hover:underline">
              {w.title}
            </button>
            <WorkItemStatusBadge status={w.status} />
            <PriorityIcon priority={w.priority} />
            <UserAvatar name={w.assigneeName} id={w.assigneeId} size="xs" />
          </li>
        );
      })}
    </ul>
  );
}
