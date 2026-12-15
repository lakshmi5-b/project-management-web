# PMT entity reference (backend DTOs)

Source of truth: `../project-management-platform-api/src/ProjectManagementPlatform.Core/DTOs/<Name>.cs`, one file per type
(e.g. `WorkItemDto.cs`, `CreateProjectRequest.cs`). Below are the shapes the UI uses most, in camelCase as they arrive over JSON.
Enum-typed fields are **strings** (member names) in responses and **numbers** in request bodies.
Dates are ISO strings; the backend uses `DateTime` without an offset — treat date-only fields
(start, end, due) as calendar dates, not instants.

## Auth
- `LoginRequest { userName; password }`
- `LoginResponse { token; expiresAt; userId; userName; fullName; role }`
- `UserDto { id; userName; email; fullName; role; isActive }`
- `RegisterUserRequest { userName; email; password; fullName; role: number }`
- JWT claims: `sub`/`nameidentifier` = userId, `unique_name`, `role` (role name), `email`.

## Project (PRJ-01..03)
- `ProjectDto { id; name; clientName; projectManagerId; projectManagerName?; startDate; endDate;
  projectType; priority; status; budget; budgetConsumed; isOnHold; isArchived }`
- `CreateProjectRequest { name; clientName; projectManagerId; startDate; endDate; projectType; priority; budget }`
- `UpdateProjectRequest` = create fields + `status; budgetConsumed; isOnHold`
- `ProjectDashboardDto { projectId; projectName; overallProgressPercent; resourceUtilizationPercent;
  pendingTasks; openRisks; openIssues; upcomingMilestones; budgetConsumptionPercent; isOnHold }`

## Work item (TSK-01, WBS)
- `WorkItemDto { id; taskCode; title; description?; itemType; status; priority; projectId; parentId?;
  assigneeId?; assigneeName?; sprintId?; releaseId?; startDate?; dueDate?; storyPoints?;
  estimatedHours; actualHours; tags? }`
- `tags` is a single string (comma-separated) — split/join in the mapping layer.
- `CreateWorkItemRequest { title; description?; itemType; priority; projectId; parentId?; assigneeId?;
  reporterId?; sprintId?; releaseId?; startDate?; dueDate?; storyPoints?; estimatedHours; tags? }`
- `UpdateWorkItemRequest { title; description?; status; priority; parentId?; assigneeId?; sprintId?;
  releaseId?; startDate?; dueDate?; storyPoints?; estimatedHours; actualHours; tags? }` — full replace,
  so send every field (start from the current DTO).
- No reporter on the DTO and no separate effort-log entity: effort = `actualHours` (TSK-04, BRD Q6).

## Dependency (DEP)
- `CreateDependencyRequest { sourceWorkItemId; targetWorkItemId; dependencyType }`

## Sprint / backlog / poker (SPR)
- `SprintDto { id; projectId; name; goal?; startDate; endDate; capacityHours; status; workItemCount }`
- `CreateSprintRequest { projectId; name; goal?; startDate; endDate; capacityHours }` — capacity is hours.
- `ReorderBacklogRequest { projectId; orderedWorkItemIds: string[] }` — the whole ordered list.
- `AssignToSprintRequest { workItemId; sprintId? }` (null = back to backlog).
- `PlanningPokerDto { id; workItemId; sprintId; status; finalPoints?; voteCount; votes?: { userId; points }[] }`
- `SprintChartsDto { sprintId; sprintName; capacityHours; committedHours; remainingHours;
  totalStoryPoints; completedStoryPoints; velocity; burndown: BurndownPoint[];
  cumulativeFlowLabels: string[]; cumulativeFlowCounts: Record<string, number> }`

## Release / milestone (REL)
- `ReleaseDto { id; projectId; version; releaseDate; releaseStatus; deploymentStatus; productionDate? }`
- `MilestoneDto { id; projectId; releaseId?; name; description?; dueDate; status; completedDate? }`

## Resource (RES)
- `ResourceDto { id; userId; fullName; skills?; experienceYears; department?; designation;
  isAvailable; isOnBench; certifications?; totalAllocationPercent }` — skills/certifications are strings.
- `CreateResourceAllocationRequest { projectId; resourceProfileId; allocationPercentage; startDate; endDate? }`
- Warn in UI when `totalAllocationPercent` would exceed 100 (BRD Q8 — backend does not block).

## Risk / issue (RSK, ISS)
- `RiskDto { id; projectId; riskCode; description; impact; probability; mitigation?; status }`
- `CreateRiskRequest { projectId; description; impact; probability; mitigation? }`
- `IssueDto { id; projectId; issueCode; description; ownerId?; severity; dueDate?; resolution?; status }`
- `CreateIssueRequest { projectId; description; ownerId?; severity; dueDate? }`

## Approvals (APR)
- `CreateApprovalRequest { area; projectId; relatedEntityId?; title; approverId }` — one approver.
- `DecideApprovalRequest { status; comments? }` (Approved / Rejected / Returned).

## Dashboards (RPT)
- `ExecutiveDashboardDto { totalProjects; onTimeProjects; delayedProjects; budgetUtilizationPercent; resourceUtilizationPercent }`
- `ProjectManagerDashboardDto { projectId; projectName; projectHealth; scheduleVarianceDays; openRisks; openIssues }`
- `TeamDashboardDto { userId; assignedTasks; dueTasks; completedTasks }`

## Search / audit (SRC, AUD)
- `SearchResultDto { entityType; entityId; title; summary? }`
- Audit: `GET /api/search/audit?entityType=&entityId=` → activity log entries.

Change requests, documents, comments, announcements, discussions, notifications, leave and
integrations: read their DTO files in that folder when building those modules.
