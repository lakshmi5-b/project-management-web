import { describe, expect, it } from "vitest";
import { roleCan } from "./capabilities";

describe("roleCan", () => {
  it("gives administrators everything", () => {
    expect(roleCan("Administrator", "admin.permissions")).toBe(true);
    expect(roleCan("Administrator", "project.archive")).toBe(true);
  });

  it("keeps admin screens away from other roles", () => {
    expect(roleCan("ProjectManager", "admin.permissions")).toBe(false);
    expect(roleCan("TeamMember", "admin.users")).toBe(false);
    expect(roleCan("HR", "admin.users")).toBe(false);
  });

  it("lets members work on items but not plan sprints", () => {
    expect(roleCan("TeamMember", "workitem.edit")).toBe(true);
    expect(roleCan("TeamMember", "sprint.manage")).toBe(false);
    expect(roleCan("TeamLead", "sprint.manage")).toBe(true);
  });

  it("matches the backend's Administrator/ProjectManager delete gates", () => {
    expect(roleCan("ProjectManager", "workitem.delete")).toBe(true);
    expect(roleCan("TeamLead", "workitem.delete")).toBe(false);
    expect(roleCan("TeamMember", "workitem.delete")).toBe(false);
    expect(roleCan("ProjectManager", "dependency.delete")).toBe(true);
    expect(roleCan("TeamLead", "dependency.delete")).toBe(false);
  });

  it("lets members add dependency links but not remove them", () => {
    expect(roleCan("TeamMember", "dependency.manage")).toBe(true);
    expect(roleCan("TeamMember", "dependency.delete")).toBe(false);
  });

  it("keeps stakeholders read-only apart from comments", () => {
    expect(roleCan("Stakeholder", "comment.create")).toBe(true);
    expect(roleCan("Stakeholder", "report.executive")).toBe(false);
    expect(roleCan("Stakeholder", "workitem.create")).toBe(false);
  });

  it("gives HR the executive dashboard and leave approval, nothing to edit work", () => {
    expect(roleCan("HR", "report.executive")).toBe(true);
    expect(roleCan("HR", "leave.manage")).toBe(true);
    expect(roleCan("HR", "comment.create")).toBe(true);
    expect(roleCan("HR", "workitem.create")).toBe(false);
    expect(roleCan("HR", "workitem.edit")).toBe(false);
    expect(roleCan("HR", "resource.assign")).toBe(false);
    expect(roleCan("HR", "project.edit")).toBe(false);
  });

  it("limits deletes and member management to admins and PMs, as the API does", () => {
    for (const cap of ["record.delete", "workitem.delete", "member.manage"] as const) {
      expect(roleCan("Administrator", cap)).toBe(true);
      expect(roleCan("ProjectManager", cap)).toBe(true);
      expect(roleCan("TeamLead", cap)).toBe(false);
      expect(roleCan("TeamMember", cap)).toBe(false);
      expect(roleCan("Stakeholder", cap)).toBe(false);
      expect(roleCan("HR", cap)).toBe(false);
    }
  });

  it("denies everything without a role", () => {
    expect(roleCan(undefined, "comment.create")).toBe(false);
  });
});
