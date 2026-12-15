import { describe, expect, it } from "vitest";
import type { Approval } from "@/lib/api/types";
import { gateState } from "./api";

const approval = (p: Partial<Approval>): Approval => ({
  id: crypto.randomUUID(),
  area: "UAT",
  projectId: "p1",
  relatedEntityId: "w1",
  title: "Sign-off",
  status: "Pending",
  requestedById: "u1",
  approverId: "u2",
  comments: null,
  createdAt: "2026-12-01T10:00:00",
  decidedAt: null,
  ...p,
});

describe("gateState", () => {
  it("only counts approvals linked to the work item", () => {
    const g = gateState([approval({ relatedEntityId: "other", status: "Approved" })], "w1");
    expect(g.approved).toBeNull();
    expect(g.linked).toHaveLength(0);
  });

  it("finds an approved and a pending request", () => {
    const g = gateState([approval({ status: "Rejected" }), approval({ status: "Pending" }), approval({ status: "Approved" })], "w1");
    expect(g.approved?.status).toBe("Approved");
    expect(g.pending?.status).toBe("Pending");
  });

  it("handles a list that hasn't loaded", () => {
    expect(gateState(undefined, "w1")).toEqual({ approved: null, pending: null, linked: [] });
  });
});
