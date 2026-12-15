"use client";

import { useQueries } from "@tanstack/react-query";
import { startOfDay } from "date-fns";
import { ChevronDown, ChevronRight, ChevronsDownUp, ChevronsUpDown, Plus } from "lucide-react";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { TypeIcon, UserAvatar } from "@/components/shared/indicators";
import { PageHeader } from "@/components/shared/page";
import { EmptyState, ErrorState } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/form-controls";
import { Skeleton } from "@/components/ui/misc";
import { useCan } from "@/features/auth/session-context";
import { SearchBox } from "@/features/governance/shared";
import { useMilestones, useProject } from "@/features/projects/api";
import { useSprints } from "@/features/sprints/api";
import { useWorkItems } from "@/features/work-items/api";
import { useCreateItem } from "@/features/work-items/create-item-dialog";
import { useItemPanel } from "@/features/work-items/item-panel";
import { api } from "@/lib/api/client";
import { WorkItemStatus } from "@/lib/api/enums";
import type { Dependency, Milestone, Sprint } from "@/lib/api/types";
import { formatDate, formatShortDate } from "@/lib/format";
import { qk } from "@/lib/query-keys";
import { Icons } from "@/lib/ui/icons";
import { isDoneLike, toneSolid, workItemStatusTone } from "@/lib/ui/semantic";
import { useUrlState } from "@/lib/use-url-state";
import { cn } from "@/lib/utils";
import {
  PX_PER_DAY,
  ROW_HEIGHT,
  buildLinks,
  buildRows,
  computeRange,
  dayOffset,
  majorSegments,
  minorSegments,
  toDay,
  weekendOffsets,
  type Range,
  type TimelineRow,
  type Zoom,
} from "./model";

const LEFT_WIDTH = 340;
const HEADER_HEIGHT = 52;
const BAND_HEIGHT = 26;
/** Dependencies are fetched per item (the API has no per-project endpoint), so cap the fan-out. */
const MAX_DEPENDENCY_LOOKUPS = 200;

const ZOOMS: { key: Zoom; label: string }[] = [
  { key: "weeks", label: "Weeks" },
  { key: "months", label: "Months" },
  { key: "quarters", label: "Quarters" },
];

/**
 * Timeline (Gantt) of a project's work: bars from start to due date in hierarchy order, sprint and
 * milestone bands, a today line and dependency connectors for all four link types (DEP-03).
 * Read-only: dates are changed in the item panel, which a click on any row opens.
 */
export function TimelineView() {
  const { projectId } = useParams<{ projectId: string }>();
  const { data: project } = useProject(projectId);
  const { data: items, isLoading, error, refetch } = useWorkItems(projectId);
  const { data: sprints } = useSprints(projectId);
  const { data: milestones } = useMilestones(projectId);
  const url = useUrlState();
  const { open } = useItemPanel();
  const { openCreate } = useCreateItem();
  const canCreate = useCan("workitem.create");

  const zoom = (ZOOMS.some((z) => z.key === url.get("zoom")) ? url.get("zoom") : "months") as Zoom;
  const hideDone = url.get("done") === "hide";
  const [search, setSearch] = useState("");
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());

  const today = useMemo(() => startOfDay(new Date()), []);
  const pxPerDay = PX_PER_DAY[zoom];

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (items ?? []).filter(
      (w) =>
        (!hideDone || !isDoneLike(w)) &&
        (!q || w.title.toLowerCase().includes(q) || w.taskCode.toLowerCase().includes(q)),
    );
  }, [items, hideDone, search]);

  const rows = useMemo(() => buildRows(filtered, collapsed), [filtered, collapsed]);
  const parentIds = useMemo(() => buildRows(filtered).filter((r) => r.hasChildren).map((r) => r.item.id), [filtered]);

  const range = useMemo(
    () =>
      computeRange(
        [
          ...buildRows(filtered).flatMap((r) => [r.span?.start, r.span?.end]),
          ...(sprints ?? []).flatMap((s) => [toDay(s.startDate), toDay(s.endDate)]),
          ...(milestones ?? []).map((m) => toDay(m.dueDate)),
          toDay(project?.startDate),
          toDay(project?.endDate),
        ],
        today,
      ),
    [filtered, sprints, milestones, project?.startDate, project?.endDate, today],
  );

  // One request per dated item; results are shared with the item panel's cache.
  const lookups = useMemo(() => rows.filter((r) => r.span).slice(0, MAX_DEPENDENCY_LOOKUPS), [rows]);
  const depQueries = useQueries({
    queries: lookups.map((r) => ({
      queryKey: qk.dependencies(r.item.id),
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        api.get<Dependency[]>(`dependencies/workitem/${r.item.id}`, undefined, signal),
      staleTime: 60_000,
    })),
  });
  const depsKey = depQueries.map((q) => q.dataUpdatedAt).join(",");
  const links = useMemo(
    () => buildLinks(rows, depQueries.flatMap((q) => q.data ?? []), range, pxPerDay),
    // depQueries is a new array every render; depsKey changes only when data does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rows, depsKey, range, pxPerDay],
  );

  const chartWidth = Math.ceil(range.days * pxPerDay);
  const todayX = (dayOffset(range, today) + 0.5) * pxPerDay;
  const hasBands = (sprints?.length ?? 0) > 0 || (milestones?.length ?? 0) > 0;
  const bandsHeight = hasBands ? BAND_HEIGHT * 2 : 0;

  // Start with today in view, and return there on zoom changes.
  const scrollRef = useRef<HTMLDivElement>(null);
  const scrollToToday = () => {
    const el = scrollRef.current;
    if (el) el.scrollLeft = Math.max(todayX - (el.clientWidth - LEFT_WIDTH) / 3, 0);
  };
  const ready = !isLoading && rows.length > 0;
  useEffect(() => {
    if (ready) scrollToToday();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, zoom]);

  const toggle = (id: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const total = items?.length ?? 0;
  const undated = rows.filter((r) => !r.span).length;

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        crumbs={[{ label: "Projects", href: "/projects" }, { label: project?.name ?? "…" }]}
        title="Timeline"
        actions={
          canCreate && (
            <Button variant="secondary" onClick={() => openCreate({ projectId })}>
              <Plus aria-hidden /> Create
            </Button>
          )
        }
      />

      <div className="flex flex-wrap items-center gap-3 px-6 pb-3">
        <SearchBox value={search} onChange={setSearch} placeholder="Search this timeline" />
        <div className="flex rounded-control border border-line bg-surface p-0.5 shadow-control" role="group" aria-label="Zoom">
          {ZOOMS.map((z) => (
            <button
              key={z.key}
              type="button"
              aria-pressed={zoom === z.key}
              onClick={() => url.set({ zoom: z.key === "months" ? null : z.key })}
              className={cn(
                "rounded-[3px] px-2.5 py-1 text-[13px] font-medium transition-colors",
                zoom === z.key ? "bg-brand-50 text-brand-700" : "text-slate-600 hover:text-ink",
              )}
            >
              {z.label}
            </button>
          ))}
        </div>
        <Button onClick={scrollToToday}>Today</Button>
        <label className="flex items-center gap-2 text-[13px] text-slate-700">
          <Checkbox checked={hideDone} onChange={(e) => url.set({ done: e.target.checked ? "hide" : null })} />
          Hide done
        </label>
        {parentIds.length > 0 && (
          <Button
            variant="ghost"
            onClick={() => setCollapsed(collapsed.size > 0 ? new Set() : new Set(parentIds))}
          >
            {collapsed.size > 0 ? <ChevronsUpDown aria-hidden /> : <ChevronsDownUp aria-hidden />}
            {collapsed.size > 0 ? "Expand all" : "Collapse all"}
          </Button>
        )}
        <Legend className="ml-auto" />
      </div>

      <div className="min-h-0 flex-1 px-6 pb-6">
        {error ? (
          <ErrorState error={error} onRetry={() => refetch()} />
        ) : isLoading ? (
          <TimelineSkeleton />
        ) : total === 0 ? (
          <EmptyState
            icon={Icons.timeline}
            title="Nothing to plan yet"
            description="Create work items and give them start and due dates to see them on the timeline."
            className="rounded-card border border-line bg-surface"
          />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={Icons.search}
            title="No matching work"
            description="Try a different search, or show done items."
            className="rounded-card border border-line bg-surface"
          />
        ) : (
          <div
            ref={scrollRef}
            className="relative h-full overflow-auto rounded-card border border-line bg-surface"
            role="region"
            aria-label="Project timeline"
            tabIndex={0}
          >
            <div className="relative" style={{ width: LEFT_WIDTH + chartWidth }}>
              <ScaleHeader range={range} zoom={zoom} pxPerDay={pxPerDay} count={rows.length} undated={undated} />

              {hasBands && (
                <Bands sprints={sprints ?? []} milestones={milestones ?? []} range={range} pxPerDay={pxPerDay} today={today} />
              )}

              <div className="relative">
                <Grid range={range} zoom={zoom} pxPerDay={pxPerDay} height={rows.length * ROW_HEIGHT} />

                {rows.map((row) => (
                  <Row
                    key={row.item.id}
                    row={row}
                    range={range}
                    pxPerDay={pxPerDay}
                    today={today}
                    todayX={todayX}
                    collapsed={collapsed.has(row.item.id)}
                    onToggle={() => toggle(row.item.id)}
                    onOpen={() => open(row.item.id)}
                  />
                ))}

                {/* Dependency connectors, under the sticky name column so they scroll beneath it. */}
                <svg
                  className="pointer-events-none absolute top-0 z-[5]"
                  style={{ left: LEFT_WIDTH }}
                  width={chartWidth}
                  height={rows.length * ROW_HEIGHT}
                  aria-hidden={links.length === 0}
                  role="img"
                  aria-label={`${links.length} dependency links`}
                >
                  <defs>
                    <marker id="tl-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                      <path d="M0,0 L8,4 L0,8 z" className="fill-slate-400" />
                    </marker>
                    <marker id="tl-arrow-bad" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                      <path d="M0,0 L8,4 L0,8 z" className="fill-red-500" />
                    </marker>
                  </defs>
                  {links.map((l) => (
                    <path
                      key={l.id}
                      d={l.path}
                      fill="none"
                      strokeWidth={1.5}
                      strokeLinejoin="round"
                      className={l.violated ? "stroke-red-500" : "stroke-slate-400"}
                      strokeDasharray={l.violated ? "4 3" : undefined}
                      markerEnd={l.violated ? "url(#tl-arrow-bad)" : "url(#tl-arrow)"}
                    >
                      <title>{l.label}</title>
                    </path>
                  ))}
                </svg>
              </div>

              {/* Today line, through the bands and every row. */}
              <div
                className="pointer-events-none absolute bottom-0 z-[6] w-px bg-brand-blue"
                style={{ left: LEFT_WIDTH + todayX, top: HEADER_HEIGHT }}
                aria-hidden
              >
                <span className="absolute -left-[3px] -top-[3px] size-[7px] rounded-full bg-brand-blue" />
              </div>
            </div>
            <span className="sr-only">
              {rows.length} work items, {links.length} dependency links, {bandsHeight > 0 ? "with sprint and milestone bands" : ""}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

/* --------------------------------- Header ---------------------------------- */

function ScaleHeader({
  range,
  zoom,
  pxPerDay,
  count,
  undated,
}: {
  range: Range;
  zoom: Zoom;
  pxPerDay: number;
  count: number;
  undated: number;
}) {
  const major = useMemo(() => majorSegments(range, zoom), [range, zoom]);
  const minor = useMemo(() => minorSegments(range, zoom), [range, zoom]);
  return (
    <div className="sticky top-0 z-20 flex border-b border-line bg-canvas" style={{ height: HEADER_HEIGHT }}>
      <div
        className="sticky left-0 z-30 flex shrink-0 flex-col justify-center border-r border-line bg-canvas px-3"
        style={{ width: LEFT_WIDTH }}
      >
        <span className="text-[12px] font-semibold text-ink">Work item</span>
        <span className="text-[11px] text-slate-500">
          {count} shown{undated > 0 ? `, ${undated} without dates` : ""}
        </span>
      </div>
      <div className="relative flex-1">
        <div className="relative h-1/2 border-b border-line">
          {major.map((s) => (
            <div
              key={s.key}
              className="absolute inset-y-0 flex items-center border-l border-line px-2 text-[12px] font-semibold text-ink"
              style={{ left: s.offset * pxPerDay, width: s.days * pxPerDay }}
            >
              <span className="sticky truncate" style={{ left: LEFT_WIDTH + 8 }}>
                {s.label}
              </span>
            </div>
          ))}
        </div>
        <div className="relative h-1/2">
          {minor.map((s) => (
            <div
              key={s.key}
              className={cn(
                "absolute inset-y-0 flex items-center border-l border-line/70 text-[11px] tabular-nums text-slate-500",
                zoom === "weeks" ? "justify-center" : "px-1.5",
              )}
              style={{ left: s.offset * pxPerDay, width: s.days * pxPerDay }}
            >
              <span className="truncate">{s.label}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Sprint spans and milestone diamonds, pinned under the scale. */
function Bands({
  sprints,
  milestones,
  range,
  pxPerDay,
  today,
}: {
  sprints: Sprint[];
  milestones: Milestone[];
  range: Range;
  pxPerDay: number;
  today: Date;
}) {
  return (
    <div className="sticky z-[15] border-b border-line bg-surface" style={{ top: HEADER_HEIGHT }}>
      <div className="relative flex" style={{ height: BAND_HEIGHT }}>
        <BandLabel>Sprints</BandLabel>
        <div className="relative flex-1">
          {sprints.map((s) => {
            const a = toDay(s.startDate);
            const b = toDay(s.endDate);
            if (!a || !b) return null;
            const current = a <= today && today <= b;
            return (
              <div
                key={s.id}
                title={`${s.name}: ${formatDate(s.startDate)} – ${formatDate(s.endDate)}`}
                className={cn(
                  "absolute inset-y-1 flex items-center truncate rounded-control px-2 text-[11px] font-medium ring-1 ring-inset",
                  current ? "bg-brand-100 text-brand-700 ring-brand-blue/25" : "bg-slate-100 text-slate-600 ring-slate-400/20",
                )}
                style={{ left: dayOffset(range, a) * pxPerDay, width: Math.max((dayOffset(range, b) - dayOffset(range, a) + 1) * pxPerDay, 4) }}
              >
                <span className="truncate">{s.name}</span>
              </div>
            );
          })}
        </div>
      </div>
      <div className="relative flex border-t border-line/60" style={{ height: BAND_HEIGHT }}>
        <BandLabel>Milestones</BandLabel>
        <div className="relative flex-1">
          {milestones.map((m) => {
            const d = toDay(m.dueDate);
            if (!d) return null;
            const done = m.status === "Achieved";
            const late = !done && d < today;
            return (
              <div
                key={m.id}
                title={`${m.name}: due ${formatDate(m.dueDate)} (${m.status})`}
                className="absolute inset-y-0 flex items-center gap-1.5 whitespace-nowrap text-[11px] font-medium text-slate-700"
                style={{ left: (dayOffset(range, d) + 0.5) * pxPerDay - 5 }}
              >
                <span
                  className={cn("size-2.5 shrink-0 rotate-45 rounded-[2px]", done ? "bg-emerald-500" : late ? "bg-red-500" : "bg-amber-500")}
                  aria-hidden
                />
                {m.name}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function BandLabel({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="sticky left-0 z-10 flex shrink-0 items-center border-r border-line bg-surface px-3 text-[11px] font-medium text-slate-500"
      style={{ width: LEFT_WIDTH }}
    >
      {children}
    </div>
  );
}

/* ---------------------------------- Rows ----------------------------------- */

/** Column lines and weekend shading behind the bars. */
function Grid({ range, zoom, pxPerDay, height }: { range: Range; zoom: Zoom; pxPerDay: number; height: number }) {
  const lines = useMemo(() => (zoom === "weeks" ? [] : minorSegments(range, zoom)), [range, zoom]);
  const weekends = useMemo(() => (zoom === "quarters" ? [] : weekendOffsets(range)), [range, zoom]);
  return (
    <div className="pointer-events-none absolute top-0" style={{ left: LEFT_WIDTH, height, width: range.days * pxPerDay }} aria-hidden>
      {weekends.map((i) => (
        <div key={`we-${i}`} className="absolute inset-y-0 bg-slate-100/60" style={{ left: i * pxPerDay, width: pxPerDay }} />
      ))}
      {lines.map((s) => (
        <div key={s.key} className="absolute inset-y-0 border-l border-line/60" style={{ left: s.offset * pxPerDay }} />
      ))}
    </div>
  );
}

function Row({
  row,
  range,
  pxPerDay,
  today,
  todayX,
  collapsed,
  onToggle,
  onOpen,
}: {
  row: TimelineRow;
  range: Range;
  pxPerDay: number;
  today: Date;
  todayX: number;
  collapsed: boolean;
  onToggle: () => void;
  onOpen: () => void;
}) {
  const { item, span, depth, hasChildren } = row;
  const done = isDoneLike(item);
  const overdue = !!span && span.kind !== "rollup" && span.kind !== "startOnly" && !done && span.end < today;
  const tone = workItemStatusTone[item.status] ?? "neutral";
  const left = span ? dayOffset(range, span.start) * pxPerDay : 0;
  const width = span ? (dayOffset(range, span.end) - dayOffset(range, span.start) + 1) * pxPerDay : 0;
  const dates = span
    ? span.kind === "dated" || span.kind === "rollup"
      ? `${formatDate(span.start)} – ${formatDate(span.end)}`
      : span.kind === "dueOnly"
        ? `Due ${formatDate(span.end)} (no start date)`
        : `Starts ${formatDate(span.start)} (no due date)`
    : "No dates";
  const tip = `${item.taskCode} ${item.title}\n${WorkItemStatus.label(item.status)}\n${dates}${overdue ? "\nOverdue" : ""}${span?.kind === "rollup" ? "\nSpan of its child items" : ""}`;

  return (
    <div
      className="group relative flex cursor-pointer border-b border-slate-100 hover:bg-brand-50/30"
      style={{ height: ROW_HEIGHT }}
      onClick={onOpen}
    >
      <div
        className="sticky left-0 z-10 flex shrink-0 items-center gap-2 border-r border-line bg-surface pr-3 group-hover:bg-[#f6f7ff]"
        style={{ width: LEFT_WIDTH, paddingLeft: 8 + depth * 16 }}
      >
        {hasChildren ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggle();
            }}
            aria-expanded={!collapsed}
            aria-label={`${collapsed ? "Expand" : "Collapse"} ${item.taskCode}`}
            className="rounded p-0.5 text-slate-500 hover:bg-slate-200 hover:text-ink"
          >
            {collapsed ? <ChevronRight className="size-3.5" /> : <ChevronDown className="size-3.5" />}
          </button>
        ) : (
          <span className="w-[18px] shrink-0" aria-hidden />
        )}
        <TypeIcon type={item.itemType} />
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpen();
          }}
          className={cn(
            "min-w-0 flex-1 truncate text-left text-[13px] hover:text-brand-blue",
            done ? "text-slate-500 line-through" : "text-slate-900",
            hasChildren && "font-medium",
          )}
          title={`${item.taskCode} ${item.title}`}
        >
          <span className="mr-1.5 text-[12px] font-medium tabular-nums text-slate-500">{item.taskCode}</span>
          {item.title}
        </button>
        <UserAvatar name={item.assigneeName} id={item.assigneeId} size="xs" />
      </div>

      <div className="relative flex-1">
        {!span ? (
          <span
            className="absolute top-1/2 -translate-y-1/2 rounded-full border border-dashed border-slate-300 px-2 text-[11px] leading-5 text-slate-500"
            style={{ left: todayX + 8 }}
            title={tip}
          >
            No dates
          </span>
        ) : span.kind === "rollup" ? (
          <span
            className="absolute top-1/2 h-2 -translate-y-1/2 rounded-sm bg-slate-400/80 before:absolute before:left-0 before:top-0 before:h-3.5 before:w-0.5 before:bg-slate-500 after:absolute after:right-0 after:top-0 after:h-3.5 after:w-0.5 after:bg-slate-500"
            style={{ left, width: Math.max(width, 4) }}
            title={tip}
          />
        ) : span.kind === "dueOnly" ? (
          <span
            className={cn("absolute top-1/2 size-3 -translate-y-1/2 rotate-45 rounded-[2px]", toneSolid[tone], overdue && "ring-2 ring-red-500 ring-offset-1")}
            style={{ left: left + pxPerDay / 2 - 6 }}
            title={tip}
          />
        ) : (
          <span
            className={cn(
              "absolute top-1/2 h-5 -translate-y-1/2 rounded-full shadow-control transition-[filter] group-hover:brightness-95",
              span.kind === "startOnly"
                ? "bg-linear-to-r from-slate-400 to-transparent"
                : cn(toneSolid[tone], done && "opacity-70", overdue && "ring-2 ring-red-500 ring-offset-1"),
            )}
            style={{ left, width: span.kind === "startOnly" ? Math.max(pxPerDay * 5, 40) : Math.max(width, 6) }}
            title={tip}
          />
        )}
        {span && (
          <span
            className="pointer-events-none absolute top-1/2 -translate-y-1/2 whitespace-nowrap text-[11px] text-slate-500"
            style={{ left: left + (span.kind === "startOnly" ? Math.max(pxPerDay * 5, 40) : Math.max(width, 12)) + 8 }}
          >
            {span.kind === "dueOnly" ? formatShortDate(span.end) : span.kind === "startOnly" ? "no due date" : `${formatShortDate(span.start)} – ${formatShortDate(span.end)}`}
            {overdue && <span className="ml-1.5 font-medium text-red-600">overdue</span>}
          </span>
        )}
      </div>
    </div>
  );
}

/* --------------------------------- Chrome ---------------------------------- */

function Legend({ className }: { className?: string }) {
  return (
    <ul className={cn("flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-slate-600", className)} aria-label="Legend">
      <li className="flex items-center gap-1.5">
        <span className="h-3 w-px bg-brand-blue" aria-hidden /> Today
      </li>
      <li className="flex items-center gap-1.5">
        <span className="size-2 rotate-45 rounded-[1px] bg-amber-500" aria-hidden /> Milestone
      </li>
      <li className="flex items-center gap-1.5">
        <span className="h-1.5 w-5 rounded-sm bg-slate-400" aria-hidden /> Span of child items
      </li>
      <li className="flex items-center gap-1.5">
        <svg width="20" height="8" aria-hidden>
          <path d="M0,4 H18" className="stroke-slate-400" strokeWidth="1.5" />
          <path d="M14,1 L19,4 L14,7 z" className="fill-slate-400" />
        </svg>
        Dependency
      </li>
      <li className="flex items-center gap-1.5">
        <span className="h-0 w-5 border-t-[1.5px] border-dashed border-red-500" aria-hidden /> Dates conflict
      </li>
    </ul>
  );
}

function TimelineSkeleton() {
  return (
    <div className="h-full overflow-hidden rounded-card border border-line bg-surface" aria-busy aria-label="Loading timeline">
      <div className="border-b border-line bg-canvas" style={{ height: HEADER_HEIGHT }} />
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 border-b border-slate-100 px-3" style={{ height: ROW_HEIGHT }}>
          <Skeleton className="h-3.5 w-64" />
          <Skeleton className="h-4" style={{ width: 120 + ((i * 53) % 160), marginLeft: 40 + ((i * 37) % 220) }} />
        </div>
      ))}
    </div>
  );
}
