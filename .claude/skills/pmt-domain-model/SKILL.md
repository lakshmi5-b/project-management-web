---
name: pmt-domain-model
description: Business domain of the Aapmor Project Management Tool, aligned to the PMS backend API (project-management-platform-api) and the BRD — entities, DTO fields, enum names and numeric values, work item hierarchy, task/issue workflows, roles, dependency types, and BRD requirement IDs (ADM, PRJ, WBS, TSK, SPR, RES, REL, RSK, ISS, CR, DOC, COL, NTF, RPT, APR, SRC, AUD, DEP). Use when writing TypeScript types, enums, labels, forms, tables or filters.
---

# PMT domain model

Sources, in order of authority:
1. **Backend code** — `project-management-platform-api` (local checkout `../project-management-platform-api`):
   enums in `src/ProjectManagementPlatform.Core/Models/Enums/` and request/response shapes in
   `src/ProjectManagementPlatform.Core/DTOs/` (one file per type).
2. Backend guide — `../project-management-platform-api/docs/PMS_Coverage_API_UI_Guide.md` (newest; coverage, gaps, endpoint list).
   A saved copy of v1.0 with notes on what changed: `docs/reference/pms-api-ui-guide.md` in this repo.
3. BRD v1.0 (7 Dec 2026) — business intent and requirement IDs.

When the backend and these notes disagree, the backend wins; update this skill.
Field-by-field reference: [reference.md](reference.md).

## Rules
- TypeScript names mirror the backend DTOs in camelCase (`taskCode`, `itemType`, `projectManagerId`).
  Don't rename (no `key`, `title`→`name` swaps) — it makes the mapping layer lie.
- All ids are **GUID strings**. Projects have no short key. Work items, risks and issues have a
  human code for display (`taskCode`, `riskCode`, `issueCode`); routes still use the GUID.
- Enum types are string unions of the backend **member names**. Responses return names
  (`"InProgress"`); JSON request bodies need the **numeric value** — see `pmt-data-layer`.
- Cite the BRD requirement ID in components that implement one (e.g. `// PRJ-03`).
- Anything open in the BRD (§13) and not settled by the backend: no invented rules, leave `// TODO(BRD-Q<n>)`.

## Enums (backend names → numeric value starts at 1, in this order)
```ts
// src/types/domain/enums.ts — keep in sync with backend AppEnums.cs / ExtendedEnums.cs
export const UserRole = ["Administrator", "ProjectManager", "TeamLead", "TeamMember", "Stakeholder"] as const;
export const ProjectType = ["FixedBid", "TimeAndMaterial", "Internal", "Maintenance", "Support"] as const;
export const ProjectPriority = ["Low", "Medium", "High", "Critical"] as const;
export const ProjectStatus = ["Planning", "Active", "OnHold", "Completed", "Archived"] as const;
export const WorkItemType = ["Epic", "Feature", "UserStory", "Bug", "Task", "SubTask"] as const;
export const WorkItemStatus = ["New", "Assigned", "InProgress", "InReview", "Testing", "Completed", "ReOpened", "Closed"] as const;
export const WorkItemPriority = ["Low", "Medium", "High", "Critical"] as const;
export const DependencyType = ["FinishToStart", "StartToStart", "FinishToFinish", "StartToFinish"] as const;
export const SprintStatus = ["Planned", "Active", "Completed"] as const;
export const ReleaseStatus = ["Planned", "InProgress", "Deployed", "Cancelled"] as const;
export const DeploymentStatus = ["NotStarted", "InProgress", "Successful", "Failed"] as const;
export const MilestoneStatus = ["Planned", "InProgress", "Achieved", "Missed", "Cancelled"] as const;
export const RiskImpact = ["Low", "Medium", "High"] as const;
export const RiskProbability = ["Low", "Medium", "High"] as const;
export const RiskStatus = ["Open", "Upcoming", "Closed"] as const;
export const IssueSeverity = ["Low", "Medium", "High", "Critical"] as const;
export const IssueStatus = ["Open", "Assigned", "Investigating", "Resolved", "Closed"] as const;
export const ChangeRequestApprovalStatus = ["Draft", "Submitted", "Approved", "Rejected"] as const;
export const DocumentCategory = ["BRD", "DesignDocument", "SOP", "MOM", "ProjectPlan", "Other", "Attachment"] as const;
export const ApprovalArea = ["Requirements", "Design", "UAT", "Release", "ChangeRequest"] as const;
export const ApprovalStatus = ["Pending", "Approved", "Rejected", "Returned"] as const;
export const NotificationChannel = ["InApp", "Email", "MicrosoftTeams"] as const;
export const NotificationEventType = ["TaskAssigned", "DueDateApproaching", "StatusChanged", "RiskAdded", "ProjectDelayed", "Mention", "ApprovalRequested", "DocumentCheckedOut"] as const;
export const LeaveStatus = ["Planned", "Approved", "Rejected", "Cancelled"] as const;
export const PlanningPokerStatus = ["Open", "Revealed", "Closed"] as const;
export const IntegrationType = ["MicrosoftTeams", "Outlook", "AzureDevOps", "GitHub", "Jenkins", "PowerBI", "SharePoint", "LeaveCalendar", "AI"] as const;

export type Enum<T extends readonly string[]> = T[number];
/** Backend numeric value: position + 1. */
export const toEnumValue = <T extends readonly string[]>(list: T, name: T[number]) => list.indexOf(name) + 1;
```
Display labels in `src/lib/labels.ts`: `TimeAndMaterial → "T&M"`, `UserStory → "User Story"`,
`SubTask → "Sub-task"`, `ReOpened → "Re-opened"`, `InProgress → "In Progress"`,
`FinishToStart → "Finish to Start"`, `DesignDocument → "Design Document"`, `MicrosoftTeams → "Microsoft Teams"`.

## Hierarchy (WBS-01)
`Project → Epic → Feature → UserStory | Bug → Task → SubTask`, linked by `parentId`.
The backend does **not** validate the hierarchy — the UI must only offer valid child types:

| Parent | Allowed children |
|---|---|
| (project root) | Epic |
| Epic | Feature |
| Feature | UserStory, Bug |
| UserStory, Bug | Task |
| Task | SubTask |

## Workflows
- Work items: `New → Assigned → InProgress → InReview → Testing → Completed → Closed`, `ReOpened` from
  Completed/Closed. Status changes go through `PUT /api/workitems/{id}` (full update). Custom workflows
  exist at `/api/workflows`; the board reads columns from there when one is defined for the project.
- Issues: `Open → Assigned → Investigating → Resolved → Closed` (`PATCH /api/issues/{id}/status`).
- Risks: `Open | Upcoming | Closed`. The BRD's "Red risk" = an Open risk with High impact (confirm; Q11).

## Modules ↔ backend
| Module | BRD | Backend controller(s) | Backend status |
|---|---|---|---|
| Auth / users / permissions / workflows | ADM | Auth, Users, Permissions, Workflows | Done (permissions = role × resource) |
| Projects + project dashboard | PRJ | Projects | Done |
| Work items + WBS | WBS, TSK | WorkItems | Done, hierarchy not validated |
| Dependencies | DEP | Dependencies | Done |
| Sprints, backlog, poker | SPR | Sprints, Backlog | Done; burnup / "2D" chart missing |
| Releases, milestones | REL | Releases, Milestones | Done |
| Resources, leave | RES | Resources, Leave | Done; local leave only |
| Risks, issues | RSK, ISS | Risks, Issues | Done |
| Change requests + templates | CR | ChangeRequests | Done |
| Documents (versions, check-in/out, upload) | DOC | Documents | Done (Azure Blob or local) |
| Comments, announcements, discussions, activity | COL | Collaboration | Done |
| Notifications | NTF | Notifications | Done (in-app; email/Teams if configured) |
| Dashboards | RPT | Dashboards | Fixed dashboards; no custom org dashboards, no email report sharing |
| Approvals | APR | Approvals | Single approver only |
| Search + audit | SRC, AUD | Search | Done |
| Integrations / AI | INT, AI | Integrations | Config stubs / placeholder only |
