import { describe, expect, it } from "vitest";
import { workItem } from "@/tests/factories";
import { applyFilters, type ItemFilters } from "./filters";

const none: ItemFilters = { q: "", assignees: [], type: "", label: "", mine: false };

describe("applyFilters", () => {
  const items = [
    workItem({ id: "1", taskCode: "TSK-1", title: "Login page", assigneeId: "me", tags: "ui, auth", itemType: "UserStory" }),
    workItem({ id: "2", taskCode: "TSK-2", title: "Fix crash", assigneeId: "you", itemType: "Bug" }),
    workItem({ id: "3", taskCode: "TSK-3", title: "Write docs", assigneeId: null }),
  ];
  const ids = (f: Partial<ItemFilters>) => applyFilters(items, { ...none, ...f }, "me").map((w) => w.id);

  it("returns everything with no filters", () => expect(ids({})).toEqual(["1", "2", "3"]));
  it("searches title and key, case-insensitively", () => {
    expect(ids({ q: "CRASH" })).toEqual(["2"]);
    expect(ids({ q: "tsk-3" })).toEqual(["3"]);
  });
  it("filters by assignee, including unassigned", () => expect(ids({ assignees: ["you", "none"] })).toEqual(["2", "3"]));
  it("filters by type, label and 'only mine'", () => {
    expect(ids({ type: "Bug" })).toEqual(["2"]);
    expect(ids({ label: "auth" })).toEqual(["1"]);
    expect(ids({ mine: true })).toEqual(["1"]);
  });
});
