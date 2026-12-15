/**
 * Backend enums.
 *
 * The API returns enum values as strings ("InProgress") but only accepts numbers in JSON request
 * bodies (no JsonStringEnumConverter is registered). Each enum is declared once here as
 * name → number, with a display label, so the rest of the app works with the string names and
 * converts at the request boundary with `toNum`.
 */

type EnumDef = Record<string, { value: number; label: string }>;

function defineEnum<const T extends EnumDef>(def: T) {
  const names = Object.keys(def) as (keyof T & string)[];
  return {
    def,
    names,
    /** Same as `names`, typed as a non-empty tuple for z.enum(). */
    tuple: names as unknown as [keyof T & string, ...(keyof T & string)[]],
    toNum: (name: keyof T & string): number => def[name].value,
    label: (name: string | null | undefined): string =>
      name && name in def ? def[name as keyof T].label : (name ?? ""),
    options: names.map((n) => ({ value: n, label: def[n].label })),
  };
}

export type EnumName<E extends { names: readonly string[] }> = E["names"][number];

export const WorkItemType = defineEnum({
  Epic: { value: 1, label: "Epic" },
  Feature: { value: 2, label: "Feature" },
  UserStory: { value: 3, label: "Story" },
  Bug: { value: 4, label: "Bug" },
  Task: { value: 5, label: "Task" },
  SubTask: { value: 6, label: "Sub-task" },
});

/**
 * Work item statuses. The standard workflow uses New ("To do"), InProgress, InReview, Testing and
 * Completed ("Done"). Assigned, ReOpened and Closed are legacy values that older rows may still carry;
 * they display but are never offered as choices (see STANDARD_STATUSES).
 */
export const WorkItemStatus = defineEnum({
  New: { value: 1, label: "To do" },
  Assigned: { value: 2, label: "Assigned" },
  InProgress: { value: 3, label: "In progress" },
  InReview: { value: 4, label: "In review" },
  Testing: { value: 5, label: "Testing" },
  Completed: { value: 6, label: "Done" },
  ReOpened: { value: 7, label: "Re-opened" },
  Closed: { value: 8, label: "Closed" },
});

/** Statuses of the standard workflow, in board order. Use for pickers and filters. */
export const STANDARD_STATUSES = ["New", "InProgress", "InReview", "Testing", "Completed"] as const;
export const standardStatusOptions = STANDARD_STATUSES.map((s) => ({ value: s, label: WorkItemStatus.label(s) }));

/** Status groups. Boards, progress and reports read the group, never a status name. */
export type StatusCategoryName = "ToDo" | "InProgress" | "Done";
export function statusCategory(status: string, fromApi?: string | null): StatusCategoryName {
  if (fromApi === "ToDo" || fromApi === "InProgress" || fromApi === "Done") return fromApi;
  if (status === "New" || status === "Assigned") return "ToDo";
  if (status === "Completed" || status === "Closed") return "Done";
  return "InProgress";
}

/** How a finished item ended. Only set while the item is Done. */
export const WorkItemResolution = defineEnum({
  Done: { value: 1, label: "Done" },
  WontDo: { value: 2, label: "Won't do" },
  Duplicate: { value: 3, label: "Duplicate" },
  CannotReproduce: { value: 4, label: "Cannot reproduce" },
});
export type WorkItemResolutionName = keyof typeof WorkItemResolution.def;

export const Priority = defineEnum({
  Low: { value: 1, label: "Low" },
  Medium: { value: 2, label: "Medium" },
  High: { value: 3, label: "High" },
  Critical: { value: 4, label: "Critical" },
});

export const ProjectType = defineEnum({
  FixedBid: { value: 1, label: "Fixed Bid" },
  TimeAndMaterial: { value: 2, label: "T&M" },
  Internal: { value: 3, label: "Internal" },
  Maintenance: { value: 4, label: "Maintenance" },
  Support: { value: 5, label: "Support" },
});

export const ProjectStatus = defineEnum({
  Planning: { value: 1, label: "Planning" },
  Active: { value: 2, label: "Active" },
  OnHold: { value: 3, label: "On Hold" },
  Completed: { value: 4, label: "Completed" },
  Archived: { value: 5, label: "Archived" },
});

export const SprintStatus = defineEnum({
  Planned: { value: 1, label: "Planned" },
  Active: { value: 2, label: "Active" },
  Completed: { value: 3, label: "Completed" },
});

export const MilestoneStatus = defineEnum({
  Planned: { value: 1, label: "Planned" },
  InProgress: { value: 2, label: "In Progress" },
  Achieved: { value: 3, label: "Achieved" },
  Missed: { value: 4, label: "Missed" },
  Cancelled: { value: 5, label: "Cancelled" },
});

export const ReleaseStatus = defineEnum({
  Planned: { value: 1, label: "Planned" },
  InProgress: { value: 2, label: "In Progress" },
  Deployed: { value: 3, label: "Deployed" },
  Cancelled: { value: 4, label: "Cancelled" },
});

export const DeploymentStatus = defineEnum({
  NotStarted: { value: 1, label: "Not Started" },
  InProgress: { value: 2, label: "In Progress" },
  Successful: { value: 3, label: "Successful" },
  Failed: { value: 4, label: "Failed" },
});

export const RiskLevel = defineEnum({
  Low: { value: 1, label: "Low" },
  Medium: { value: 2, label: "Medium" },
  High: { value: 3, label: "High" },
});

export const RiskStatus = defineEnum({
  Open: { value: 1, label: "Open" },
  Upcoming: { value: 2, label: "Upcoming" },
  Closed: { value: 3, label: "Closed" },
});

export const IssueSeverity = defineEnum({
  Low: { value: 1, label: "Low" },
  Medium: { value: 2, label: "Medium" },
  High: { value: 3, label: "High" },
  Critical: { value: 4, label: "Critical" },
});

export const IssueStatus = defineEnum({
  Open: { value: 1, label: "Open" },
  Assigned: { value: 2, label: "Assigned" },
  Investigating: { value: 3, label: "Investigating" },
  Resolved: { value: 4, label: "Resolved" },
  Closed: { value: 5, label: "Closed" },
});

export const ChangeRequestStatus = defineEnum({
  Draft: { value: 1, label: "Draft" },
  Submitted: { value: 2, label: "Submitted" },
  Approved: { value: 3, label: "Approved" },
  Rejected: { value: 4, label: "Rejected" },
});

export const ApprovalArea = defineEnum({
  Requirements: { value: 1, label: "Requirements" },
  Design: { value: 2, label: "Design" },
  UAT: { value: 3, label: "UAT" },
  Release: { value: 4, label: "Release" },
  ChangeRequest: { value: 5, label: "Change Request" },
});

export const ApprovalStatus = defineEnum({
  Pending: { value: 1, label: "Pending" },
  Approved: { value: 2, label: "Approved" },
  Rejected: { value: 3, label: "Rejected" },
  Returned: { value: 4, label: "Returned" },
});

export const DependencyType = defineEnum({
  FinishToStart: { value: 1, label: "Finish to Start" },
  StartToStart: { value: 2, label: "Start to Start" },
  FinishToFinish: { value: 3, label: "Finish to Finish" },
  StartToFinish: { value: 4, label: "Start to Finish" },
});

export const DocumentCategory = defineEnum({
  BRD: { value: 1, label: "BRD" },
  DesignDocument: { value: 2, label: "Design Document" },
  SOP: { value: 3, label: "SOP" },
  MOM: { value: 4, label: "MOM" },
  ProjectPlan: { value: 5, label: "Project Plan" },
  Other: { value: 6, label: "Other" },
  Attachment: { value: 7, label: "Attachment" },
});

export const LeaveStatus = defineEnum({
  Planned: { value: 1, label: "Planned" },
  Approved: { value: 2, label: "Approved" },
  Rejected: { value: 3, label: "Rejected" },
  Cancelled: { value: 4, label: "Cancelled" },
});

export const UserRole = defineEnum({
  Administrator: { value: 1, label: "Administrator" },
  ProjectManager: { value: 2, label: "Project Manager" },
  TeamLead: { value: 3, label: "Team Lead" },
  TeamMember: { value: 4, label: "Team Member" },
  Stakeholder: { value: 5, label: "Stakeholder" },
  HR: { value: 6, label: "HR" },
});

export const IntegrationType = defineEnum({
  MicrosoftTeams: { value: 1, label: "Microsoft Teams" },
  Outlook: { value: 2, label: "Outlook" },
  AzureDevOps: { value: 3, label: "Azure DevOps" },
  GitHub: { value: 4, label: "GitHub" },
  Jenkins: { value: 5, label: "Jenkins" },
  PowerBI: { value: 6, label: "Power BI" },
  SharePoint: { value: 7, label: "SharePoint" },
  LeaveCalendar: { value: 8, label: "Leave Calendar" },
  AI: { value: 9, label: "AI" },
});

export const NotificationEventType = defineEnum({
  TaskAssigned: { value: 1, label: "Task assigned" },
  DueDateApproaching: { value: 2, label: "Due date approaching" },
  StatusChanged: { value: 3, label: "Status changed" },
  RiskAdded: { value: 4, label: "Risk added" },
  ProjectDelayed: { value: 5, label: "Project delayed" },
  Mention: { value: 6, label: "Mention" },
  ApprovalRequested: { value: 7, label: "Approval requested" },
  DocumentCheckedOut: { value: 8, label: "Document checked out" },
  LeaveRequested: { value: 9, label: "Leave requested" },
  LeaveApproved: { value: 10, label: "Leave approved" },
  LeaveRejected: { value: 11, label: "Leave rejected" },
});

export type WorkItemTypeName = EnumName<typeof WorkItemType>;
export type WorkItemStatusName = EnumName<typeof WorkItemStatus>;
export type PriorityName = EnumName<typeof Priority>;
export type ProjectTypeName = EnumName<typeof ProjectType>;
export type ProjectStatusName = EnumName<typeof ProjectStatus>;
export type RoleName = EnumName<typeof UserRole>;
