import {
  addDays,
  differenceInCalendarDays,
  eachMonthOfInterval,
  eachQuarterOfInterval,
  eachWeekOfInterval,
  endOfMonth,
  endOfQuarter,
  format,
  isValid,
  parseISO,
  startOfDay,
} from "date-fns";
import type { Dependency, WorkItem } from "@/lib/api/types";

/**
 * Timeline (Gantt) maths, kept free of React so it can be unit-tested: which rows to draw, where each
 * bar starts and ends, the visible date range, the header segments and the dependency link paths.
 */

export type Zoom = "weeks" | "months" | "quarters";

/** Pixels per day at each zoom level. */
export const PX_PER_DAY: Record<Zoom, number> = { weeks: 32, months: 10, quarters: 3.5 };

export const ROW_HEIGHT = 36;

/**
 * - dated: has a start and a due date.
 * - dueOnly / startOnly: one date; drawn as a marker on that day.
 * - rollup: no dates of its own; spans its children (drawn as a thin summary bar).
 */
export interface Span {
  start: Date;
  end: Date;
  kind: "dated" | "dueOnly" | "startOnly" | "rollup";
}

export interface TimelineRow {
  item: WorkItem;
  depth: number;
  hasChildren: boolean;
  span: Span | null;
}

export function toDay(value: string | null | undefined): Date | null {
  if (!value) return null;
  const d = parseISO(value);
  return isValid(d) ? startOfDay(d) : null;
}

export function ownSpan(item: Pick<WorkItem, "startDate" | "dueDate">): Span | null {
  const start = toDay(item.startDate);
  const due = toDay(item.dueDate);
  if (start && due) return due < start ? { start: due, end: start, kind: "dated" } : { start, end: due, kind: "dated" };
  if (due) return { start: due, end: due, kind: "dueOnly" };
  if (start) return { start, end: start, kind: "startOnly" };
  return null;
}

/**
 * Rows in hierarchy order (parents above their children), siblings by start date then code.
 * Children of a collapsed parent are left out. Items whose parent isn't in the list become roots.
 */
export function buildRows(items: WorkItem[], collapsed: ReadonlySet<string> = new Set()): TimelineRow[] {
  const byId = new Map(items.map((w) => [w.id, w]));
  const children = new Map<string, WorkItem[]>();
  const roots: WorkItem[] = [];
  for (const w of items) {
    if (w.parentId && w.parentId !== w.id && byId.has(w.parentId)) {
      const list = children.get(w.parentId) ?? [];
      list.push(w);
      children.set(w.parentId, list);
    } else {
      roots.push(w);
    }
  }

  const spans = new Map<string, Span | null>();
  const visiting = new Set<string>();
  const spanFor = (w: WorkItem): Span | null => {
    if (spans.has(w.id)) return spans.get(w.id) ?? null;
    if (visiting.has(w.id)) return null; // parent cycle in bad data
    visiting.add(w.id);
    let span = ownSpan(w);
    if (!span) {
      const kids = (children.get(w.id) ?? []).map(spanFor).filter((s): s is Span => s !== null);
      if (kids.length > 0) {
        span = {
          start: new Date(Math.min(...kids.map((k) => k.start.getTime()))),
          end: new Date(Math.max(...kids.map((k) => k.end.getTime()))),
          kind: "rollup",
        };
      }
    }
    visiting.delete(w.id);
    spans.set(w.id, span);
    return span;
  };

  const order = (a: WorkItem, b: WorkItem) => {
    const sa = spanFor(a)?.start.getTime();
    const sb = spanFor(b)?.start.getTime();
    if (sa !== sb) {
      if (sa === undefined) return 1; // undated last
      if (sb === undefined) return -1;
      return sa - sb;
    }
    return a.taskCode.localeCompare(b.taskCode, undefined, { numeric: true });
  };

  const rows: TimelineRow[] = [];
  const emitted = new Set<string>();
  const walk = (w: WorkItem, depth: number) => {
    if (emitted.has(w.id)) return;
    emitted.add(w.id);
    const kids = children.get(w.id) ?? [];
    rows.push({ item: w, depth, hasChildren: kids.length > 0, span: spanFor(w) });
    if (!collapsed.has(w.id)) [...kids].sort(order).forEach((k) => walk(k, depth + 1));
  };
  [...roots].sort(order).forEach((w) => walk(w, 0));
  // Items caught in a parent cycle have no root; show them at the top level instead of dropping them.
  for (const w of items) {
    if (emitted.has(w.id)) continue;
    let hidden = false;
    for (let p = w.parentId, hops = 0; p && hops < 20; p = byId.get(p)?.parentId ?? null, hops++) {
      if (emitted.has(p)) {
        hidden = true; // under a collapsed (and already shown) ancestor
        break;
      }
    }
    if (!hidden) walk(w, 0);
  }
  return rows;
}

export interface Range {
  start: Date;
  /** Number of days shown, including the first and last. */
  days: number;
}

/** The window of days to draw: everything dated plus today, with breathing room either side. */
export function computeRange(dates: (Date | null | undefined)[], today: Date): Range {
  const times = dates.filter((d): d is Date => !!d).map((d) => d.getTime());
  times.push(startOfDay(today).getTime());
  const first = addDays(new Date(Math.min(...times)), -10);
  const last = addDays(new Date(Math.max(...times)), 21);
  // Never draw a cramped chart for a project with a single date.
  const days = Math.max(differenceInCalendarDays(last, first) + 1, 60);
  return { start: first, days };
}

export function dayOffset(range: Range, date: Date): number {
  return differenceInCalendarDays(date, range.start);
}

export interface Segment {
  key: string;
  label: string;
  /** Days from the range start. */
  offset: number;
  days: number;
}

function clip(range: Range, from: Date, to: Date, key: string, label: string): Segment | null {
  const a = Math.max(dayOffset(range, from), 0);
  const b = Math.min(dayOffset(range, to), range.days - 1);
  return b < a ? null : { key, label, offset: a, days: b - a + 1 };
}

/** Top header row: months (weeks/months zoom) or quarters (quarters zoom). */
export function majorSegments(range: Range, zoom: Zoom): Segment[] {
  const interval = { start: range.start, end: addDays(range.start, range.days - 1) };
  if (zoom === "quarters") {
    return eachQuarterOfInterval(interval)
      .map((q) => clip(range, q, endOfQuarter(q), `q-${q.toISOString()}`, format(q, "QQQ yyyy")))
      .filter((s): s is Segment => s !== null);
  }
  return eachMonthOfInterval(interval)
    .map((m) => clip(range, m, endOfMonth(m), `m-${m.toISOString()}`, format(m, "MMMM yyyy")))
    .filter((s): s is Segment => s !== null);
}

/** Bottom header row: days (weeks zoom), weeks (months zoom) or months (quarters zoom). */
export function minorSegments(range: Range, zoom: Zoom): Segment[] {
  const end = addDays(range.start, range.days - 1);
  const interval = { start: range.start, end };
  if (zoom === "weeks") {
    return Array.from({ length: range.days }, (_, i) => {
      const d = addDays(range.start, i);
      return { key: `d-${i}`, label: format(d, "d"), offset: i, days: 1 };
    });
  }
  if (zoom === "months") {
    return eachWeekOfInterval(interval, { weekStartsOn: 1 })
      .map((w) => clip(range, w, addDays(w, 6), `w-${w.toISOString()}`, format(w, "d MMM")))
      .filter((s): s is Segment => s !== null);
  }
  return eachMonthOfInterval(interval)
    .map((m) => clip(range, m, endOfMonth(m), `m-${m.toISOString()}`, format(m, "MMM")))
    .filter((s): s is Segment => s !== null);
}

/** Offsets (in days) of Saturdays and Sundays, for shading at the weeks zoom. */
export function weekendOffsets(range: Range): number[] {
  const out: number[] = [];
  for (let i = 0; i < range.days; i++) {
    const dow = addDays(range.start, i).getDay();
    if (dow === 0 || dow === 6) out.push(i);
  }
  return out;
}

export interface Link {
  id: string;
  path: string;
  /** The successor is scheduled before its predecessor allows (e.g. starts before the predecessor ends). */
  violated: boolean;
  label: string;
}

const TYPE_ENDS: Record<string, { from: "start" | "end"; to: "start" | "end"; label: string }> = {
  FinishToStart: { from: "end", to: "start", label: "finish to start" },
  StartToStart: { from: "start", to: "start", label: "start to start" },
  FinishToFinish: { from: "end", to: "end", label: "finish to finish" },
  StartToFinish: { from: "start", to: "end", label: "start to finish" },
};

/**
 * Dependency connectors between visible, dated rows. Source = predecessor, target = successor.
 * Coordinates are pixels inside the chart area (x from the range start, y from the first row).
 */
export function buildLinks(rows: TimelineRow[], deps: Dependency[], range: Range, pxPerDay: number): Link[] {
  const index = new Map(rows.map((r, i) => [r.item.id, i]));
  const links: Link[] = [];
  const seen = new Set<string>();
  for (const dep of deps) {
    if (seen.has(dep.id)) continue;
    seen.add(dep.id);
    const si = index.get(dep.sourceWorkItemId);
    const ti = index.get(dep.targetWorkItemId);
    if (si === undefined || ti === undefined || si === ti) continue;
    const s = rows[si];
    const t = rows[ti];
    if (!s.span || !t.span) continue;
    const ends = TYPE_ENDS[dep.dependencyType] ?? TYPE_ENDS.FinishToStart;

    const edge = (span: Span, side: "start" | "end") =>
      side === "start" ? dayOffset(range, span.start) * pxPerDay : (dayOffset(range, span.end) + 1) * pxPerDay;
    const x1 = edge(s.span, ends.from);
    const x2 = edge(t.span, ends.to);
    const y1 = si * ROW_HEIGHT + ROW_HEIGHT / 2;
    const y2 = ti * ROW_HEIGHT + ROW_HEIGHT / 2;
    const out = ends.from === "end" ? 1 : -1; // leave the source to the right of its end, or left of its start
    const into = ends.to === "start" ? -1 : 1; // arrive at the target from the left of its start, or right of its end
    const gap = 10;
    const a = x1 + out * gap;
    const b = x2 + into * gap;
    const direct = out === 1 && into === -1 && b >= a;
    const midY = y1 + (y2 > y1 ? 1 : -1) * (ROW_HEIGHT / 2);
    const path = direct
      ? `M${x1},${y1} H${a} V${y2} H${x2}`
      : `M${x1},${y1} H${a} V${midY} H${b} V${y2} H${x2}`;

    const from = ends.from === "start" ? s.span.start : s.span.end;
    const to = ends.to === "start" ? t.span.start : t.span.end;
    // Finish-to-start needs the successor to begin after the predecessor's last day; the others allow the same day.
    const violated = dep.dependencyType === "FinishToStart" || !(dep.dependencyType in TYPE_ENDS) ? to <= from : to < from;

    links.push({
      id: dep.id,
      path,
      violated,
      label: `${s.item.taskCode} → ${t.item.taskCode} (${ends.label})${violated ? ": dates conflict" : ""}`,
    });
  }
  return links;
}
