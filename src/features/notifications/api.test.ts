import { describe, expect, it } from "vitest";
import type { AppNotification } from "@/lib/api/types";
import { notificationHref } from "./api";

function n(over: Partial<AppNotification>): AppNotification {
  return {
    id: "n1",
    eventType: "TaskAssigned",
    channel: "InApp",
    title: "",
    message: "",
    isRead: false,
    relatedEntityId: "e1",
    relatedEntityType: "WorkItem",
    createdAt: "2026-12-15T00:00:00Z",
    ...over,
  };
}

describe("notificationHref", () => {
  it("opens work items", () => {
    expect(notificationHref(n({ relatedEntityType: "WorkItem" }))).toBe("/items/e1");
  });

  it("opens a project's summary rather than the bare project URL", () => {
    expect(notificationHref(n({ relatedEntityType: "Project", relatedEntityId: "p1" }))).toBe("/projects/p1/summary");
  });

  it("sends leave requests to the review queue and decisions to the requester's own leave", () => {
    expect(notificationHref(n({ eventType: "LeaveRequested", relatedEntityType: "Leave" }))).toBe("/leave?tab=review");
    expect(notificationHref(n({ eventType: "LeaveApproved", relatedEntityType: null, relatedEntityId: null }))).toBe("/leave?tab=mine");
    expect(notificationHref(n({ eventType: "LeaveRejected", relatedEntityType: "Leave" }))).toBe("/leave?tab=mine");
  });

  it("returns null when there is nothing to open", () => {
    expect(notificationHref(n({ relatedEntityId: null }))).toBeNull();
    expect(notificationHref(n({ relatedEntityType: "Something" }))).toBeNull();
  });
});
