import { describe, expect, it } from "vitest";
import { filterParams } from "@/features/work-items/filters";
import { viewHref, viewPageOf, viewQuery } from "./saved-views";

const P = "44444444-4444-4444-4444-444444444444";

describe("saved views", () => {
  it("normalises queries so the same filters always match", () => {
    expect(viewQuery("type=Bug&assignee=a,b")).toBe("assignee=a%2Cb&type=Bug");
    expect(viewQuery("assignee=a%2Cb&type=Bug")).toBe("assignee=a%2Cb&type=Bug");
  });

  it("ignores the open item panel and empty values", () => {
    expect(viewQuery("item=123&q=&mine=1")).toBe("mine=1");
  });

  it("knows which pages support views", () => {
    expect(viewPageOf(`/projects/${P}/board`)).toEqual({ projectId: P, page: "board" });
    expect(viewPageOf(`/projects/${P}/items`)).toEqual({ projectId: P, page: "items" });
    expect(viewPageOf(`/projects/${P}/summary`)).toBeNull();
    expect(viewPageOf("/projects")).toBeNull();
  });

  it("builds links back to the view", () => {
    expect(viewHref({ projectId: P, page: "backlog", query: "mine=1" })).toBe(`/projects/${P}/backlog?mine=1`);
    expect(viewHref({ projectId: P, page: "board", query: "" })).toBe(`/projects/${P}/board`);
  });
});

describe("quick filters in the page address", () => {
  it("writes only what changed and removes empty values", () => {
    expect(filterParams({ assignees: ["a", "none"], mine: true })).toEqual({ assignee: "a,none", mine: "1" });
    expect(filterParams({ q: "  ", type: "", assignees: [], mine: false })).toEqual({ q: null, type: null, assignee: null, mine: null });
  });
});
