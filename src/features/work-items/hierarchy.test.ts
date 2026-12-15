import { describe, expect, it } from "vitest";
import { workItem } from "@/tests/factories";
import { ancestorChain, parentRequired, validParents } from "./hierarchy";

describe("WBS hierarchy", () => {
  const epic = workItem({ id: "e", itemType: "Epic" });
  const feature = workItem({ id: "f", itemType: "Feature", parentId: "e" });
  const story = workItem({ id: "s", itemType: "UserStory", parentId: "f" });
  const task = workItem({ id: "t", itemType: "Task", parentId: "s" });
  const all = [epic, feature, story, task];

  it("only offers parents one level up", () => {
    expect(validParents(all, "Feature").map((w) => w.id)).toEqual(["e"]);
    expect(validParents(all, "Task").map((w) => w.id)).toEqual(["s"]);
    expect(validParents(all, "Epic")).toEqual([]);
  });

  it("never offers an item as its own parent", () => {
    expect(validParents(all, "Task", "s")).toEqual([]);
  });

  it("requires a parent only for sub-tasks", () => {
    expect(parentRequired("SubTask")).toBe(true);
    expect(parentRequired("Task")).toBe(false);
  });

  it("builds the breadcrumb from the root down and survives cycles", () => {
    const byId = new Map(all.map((w) => [w.id, w]));
    expect(ancestorChain(task, byId).map((w) => w.id)).toEqual(["e", "f", "s"]);
    const loopA = workItem({ id: "a", parentId: "b" });
    const loopB = workItem({ id: "b", parentId: "a" });
    expect(ancestorChain(loopA, new Map([["a", loopA], ["b", loopB]])).map((w) => w.id)).toEqual(["b"]);
  });
});
