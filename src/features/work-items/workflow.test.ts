import { describe, expect, it } from "vitest";
import { defaultWorkflow } from "@/tests/factories";
import { checkTransition, workflowStatuses } from "./api";

describe("checkTransition (mirrors the backend's CanTransitionAsync)", () => {
  it("allows a transition listed in the workflow", () => {
    expect(checkTransition(defaultWorkflow, "New", "Assigned", "TeamMember")).toEqual({ allowed: true, requiresApproval: false });
  });

  it("blocks a transition the workflow doesn't list", () => {
    const r = checkTransition(defaultWorkflow, "New", "Completed", "ProjectManager");
    expect(r.allowed).toBe(false);
    expect(r.reason).toMatch(/doesn't allow To do → Done/);
  });

  it("flags transitions that need an approval", () => {
    expect(checkTransition(defaultWorkflow, "Testing", "Completed", "TeamMember")).toEqual({ allowed: true, requiresApproval: true });
  });

  it("restricts role-limited transitions, except for administrators", () => {
    expect(checkTransition(defaultWorkflow, "Completed", "Closed", "TeamMember").allowed).toBe(false);
    expect(checkTransition(defaultWorkflow, "Completed", "Closed", "TeamLead").allowed).toBe(true);
    expect(checkTransition(defaultWorkflow, "Completed", "Closed", "Administrator").allowed).toBe(true);
  });

  it("treats a missing workflow as 'anything goes' and same-status as a no-op", () => {
    expect(checkTransition(null, "New", "Closed", "TeamMember").allowed).toBe(true);
    expect(checkTransition(defaultWorkflow, "New", "New", "Administrator").allowed).toBe(false);
  });
});

describe("workflowStatuses", () => {
  it("returns the workflow's statuses in enum order", () => {
    expect(workflowStatuses(defaultWorkflow)).toEqual(["New", "Assigned", "InProgress", "InReview", "Testing", "Completed", "ReOpened", "Closed"]);
  });

  it("falls back to every status when there is no workflow", () => {
    expect(workflowStatuses(null)).toHaveLength(8);
  });
});
