import { describe, expect, it } from "vitest";
import type { Dependency, WorkItem } from "@/lib/api/types";
import { ROW_HEIGHT, buildLinks, buildRows, computeRange, dayOffset, majorSegments, minorSegments, ownSpan } from "./model";

function item(over: Partial<WorkItem> & { id: string }): WorkItem {
  return {
    taskCode: over.id.toUpperCase(),
    title: over.id,
    description: null,
    itemType: "Task",
    status: "New",
    priority: "Medium",
    projectId: "p",
    parentId: null,
    assigneeId: null,
    assigneeName: null,
    sprintId: null,
    releaseId: null,
    startDate: null,
    dueDate: null,
    storyPoints: null,
    estimatedHours: 0,
    actualHours: 0,
    tags: null,
    ...over,
  } as WorkItem;
}

const d = (s: string) => `${s}T00:00:00`;

describe("ownSpan", () => {
  it("uses start and due dates", () => {
    const s = ownSpan({ startDate: d("2026-12-01"), dueDate: d("2026-12-05") });
    expect(s?.kind).toBe("dated");
    expect(s && dayOffset({ start: s.start, days: 10 }, s.end)).toBe(4);
  });
  it("swaps a due date that is before the start", () => {
    const s = ownSpan({ startDate: d("2026-12-05"), dueDate: d("2026-12-01") });
    expect(s!.start < s!.end).toBe(true);
  });
  it("marks single dates and missing dates", () => {
    expect(ownSpan({ startDate: null, dueDate: d("2026-12-05") })?.kind).toBe("dueOnly");
    expect(ownSpan({ startDate: d("2026-12-05"), dueDate: null })?.kind).toBe("startOnly");
    expect(ownSpan({ startDate: null, dueDate: null })).toBeNull();
  });
});

describe("buildRows", () => {
  const items = [
    item({ id: "t2", parentId: "s1", startDate: d("2026-12-08"), dueDate: d("2026-12-10") }),
    item({ id: "e1", itemType: "Epic" }),
    item({ id: "s1", parentId: "e1", itemType: "UserStory" }),
    item({ id: "t1", parentId: "s1", startDate: d("2026-12-01"), dueDate: d("2026-12-03") }),
    item({ id: "loose" }),
    item({ id: "orphan", parentId: "gone", dueDate: d("2026-11-20") }),
  ];

  it("orders parents above children, siblings by start date, undated last", () => {
    expect(buildRows(items).map((r) => `${r.depth}:${r.item.id}`)).toEqual(["0:orphan", "0:e1", "1:s1", "2:t1", "2:t2", "0:loose"]);
  });

  it("rolls child dates up to undated parents", () => {
    const epic = buildRows(items).find((r) => r.item.id === "e1")!;
    expect(epic.span?.kind).toBe("rollup");
    expect(epic.hasChildren).toBe(true);
    expect(dayOffset({ start: epic.span!.start, days: 30 }, epic.span!.end)).toBe(9);
  });

  it("hides the children of collapsed rows", () => {
    expect(buildRows(items, new Set(["s1"])).map((r) => r.item.id)).toEqual(["orphan", "e1", "s1", "loose"]);
  });

  it("keeps items that are caught in a parent cycle", () => {
    const cyc = [item({ id: "a", parentId: "b" }), item({ id: "b", parentId: "a" })];
    expect(buildRows(cyc).map((r) => r.item.id).sort()).toEqual(["a", "b"]);
  });
});

describe("range and header", () => {
  const today = new Date(2026, 11, 11);
  it("pads around the dates and includes today", () => {
    const range = computeRange([new Date(2026, 11, 1), new Date(2027, 1, 1)], today);
    expect(dayOffset(range, new Date(2026, 11, 1))).toBe(10);
    expect(range.days).toBe(10 + 62 + 21 + 1);
  });
  it("never gets narrower than 60 days", () => {
    expect(computeRange([], today).days).toBe(60);
  });
  it("splits the range into segments that cover it exactly", () => {
    const range = computeRange([new Date(2026, 11, 1), new Date(2027, 1, 1)], today);
    for (const zoom of ["weeks", "months", "quarters"] as const) {
      for (const segs of [majorSegments(range, zoom), minorSegments(range, zoom)]) {
        expect(segs[0].offset).toBe(0);
        expect(segs.reduce((n, s) => n + s.days, 0)).toBe(range.days);
      }
    }
  });
});

describe("buildLinks", () => {
  const rows = buildRows([
    item({ id: "a", startDate: d("2026-12-01"), dueDate: d("2026-12-05") }),
    item({ id: "b", startDate: d("2026-12-08"), dueDate: d("2026-12-10") }),
    item({ id: "c", startDate: d("2026-12-03"), dueDate: d("2026-12-12") }),
    item({ id: "z" }),
  ]);
  const range = { start: new Date(2026, 10, 30), days: 30 };
  const dep = (id: string, s: string, t: string, type = "FinishToStart"): Dependency => ({
    id,
    sourceWorkItemId: s,
    targetWorkItemId: t,
    dependencyType: type,
  });

  it("draws from the predecessor's end to the successor's start", () => {
    const [link] = buildLinks(rows, [dep("1", "a", "b")], range, 10);
    // rows: a (0), c (1), b (2). a ends 5 Dec → x = 6 days * 10; b starts 8 Dec → x = 80.
    expect(link.path).toBe(`M60,${ROW_HEIGHT / 2} H70 V${2 * ROW_HEIGHT + ROW_HEIGHT / 2} H80`);
    expect(link.violated).toBe(false);
  });

  it("flags a successor that starts before its predecessor finishes", () => {
    const [link] = buildLinks(rows, [dep("1", "a", "c")], range, 10);
    expect(link.violated).toBe(true);
  });

  it("skips undated rows, hidden rows and duplicates", () => {
    expect(buildLinks(rows, [dep("1", "a", "z"), dep("2", "a", "missing"), dep("3", "a", "b"), dep("3", "a", "b")], range, 10)).toHaveLength(1);
  });

  it("allows same-day links for start-to-start", () => {
    const [link] = buildLinks(rows, [dep("1", "a", "a2", "StartToStart")], range, 10);
    expect(link).toBeUndefined();
    const same = buildRows([
      item({ id: "a", startDate: d("2026-12-01"), dueDate: d("2026-12-05") }),
      item({ id: "b", startDate: d("2026-12-01"), dueDate: d("2026-12-10") }),
    ]);
    expect(buildLinks(same, [dep("1", "a", "b", "StartToStart")], range, 10)[0].violated).toBe(false);
  });
});
