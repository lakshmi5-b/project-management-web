import { describe, expect, it } from "vitest";
import type { User } from "@/lib/api/types";
import { approverCandidates, type ProjectMember } from "./members-api";

const user = (id: string, role: User["role"]): User => ({ id, userName: id, email: `${id}@x.com`, fullName: id.toUpperCase(), role, isActive: true });
const member = (userId: string, projectRole: string): ProjectMember => ({
  id: `m-${userId}`,
  projectId: "p1",
  userId,
  userName: userId,
  fullName: userId,
  email: "",
  globalRole: "TeamMember",
  projectRole,
  assignedById: null,
  assignedAt: "2026-12-01T00:00:00Z",
});

describe("approverCandidates", () => {
  const users = [user("admin", "Administrator"), user("pm", "ProjectManager"), user("lead", "TeamMember"), user("dev", "TeamMember"), user("me", "TeamLead"), user("otherpm", "ProjectManager")];
  const members = [member("pm", "ProjectManager"), member("lead", "TeamLead"), member("dev", "TeamMember"), member("me", "TeamLead")];

  it("offers the project's managers and leads plus administrators, never the requester", () => {
    const ids = approverCandidates(users, members, "me").map((u) => u.id);
    expect(ids).toEqual(["admin", "pm", "lead"]);
  });

  it("uses the project role, not the global role", () => {
    const lead = approverCandidates(users, members, "me").find((u) => u.id === "lead");
    expect(lead?.approverRole).toBe("Team Lead");
    expect(approverCandidates(users, members, "me").some((u) => u.id === "otherpm")).toBe(false);
  });

  it("falls back to administrators while members are unknown", () => {
    expect(approverCandidates(users, undefined, "me").map((u) => u.id)).toEqual(["admin"]);
  });
});
