import type { Sprint, Workflow, WorkItem } from "@/lib/api/types";

/** Small builders so tests state only the fields they care about. */
export function workItem(p: Partial<WorkItem> = {}): WorkItem {
  return {
    id: crypto.randomUUID(),
    taskCode: "TSK-1",
    title: "Item",
    description: null,
    itemType: "Task",
    status: "New",
    priority: "Medium",
    projectId: "p1",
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
    ...p,
  };
}

export function sprint(p: Partial<Sprint> = {}): Sprint {
  return {
    id: crypto.randomUUID(),
    projectId: "p1",
    name: "Sprint 1",
    goal: null,
    startDate: "2026-12-01T00:00:00",
    endDate: "2026-12-14T00:00:00",
    capacityHours: 200,
    status: "Planned",
    workItemCount: 0,
    ...p,
  };
}

/** The workflow the backend seeds (DbSeeder.SeedDefaultWorkflowAsync). */
export const defaultWorkflow: Workflow = {
  id: "wf",
  name: "Default",
  entityType: "WorkItem",
  isDefault: true,
  isActive: true,
  transitions: [
    ["New", "Assigned"],
    ["Assigned", "InProgress"],
    ["InProgress", "InReview"],
    ["InReview", "Testing"],
    ["Testing", "Completed", true],
    ["Completed", "Closed", true, "TeamLead"],
    ["Completed", "ReOpened"],
    ["ReOpened", "InProgress"],
  ].map(([fromStatus, toStatus, requiresApproval = false, allowedRole = null], i) => ({
    id: `t${i}`,
    fromStatus: fromStatus as string,
    toStatus: toStatus as string,
    requiresApproval: requiresApproval as boolean,
    allowedRole: allowedRole as string | null,
  })),
};
