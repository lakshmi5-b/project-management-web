# PMS API: BRD coverage, API catalog and UI guide (v1.0, 10 Dec 2026)

> Saved from `PMS_Coverage_API_UI_Guide 1.docx` (supplied 11 Dec 2026) for reference.
> The most current and detailed version lives in the backend repo:
> `project-management-platform-api/docs/PMS_Coverage_API_UI_Guide.md` (usually `../project-management-platform-api/docs/`).
> When they differ, the backend copy and the backend code win.
>
> Known to be out of date in this version:
> - "Task-level attachments: Missing" is no longer true. Documents have a `WorkItemId`;
>   use `GET /api/documents/workitem/{workItemId}` and `POST /api/documents/upload` with `workItemId`.
> - The API project is now `src/ProjectManagementPlatform.API` (not `src/PMS.API`):
>   `dotnet run --project src/ProjectManagementPlatform.API`.
> - The blob settings section is now `DocumentBlobStorage` (not `AzureBlobStorage`).
> - Section 5 suggests storing the token client-side and enabling CORS. This frontend does neither:
>   it uses a backend-for-frontend with an httpOnly cookie (see `pmt-data-layer` skill).
> - Request bodies need numeric enum values; responses return names (see `pmt-data-layer`).

---


Base URL (dev): http://localhost:5053   |   Swagger: http://localhost:5053/swagger

# 1. BRD Coverage – Covered

The following BRD capabilities are implemented in the current API:

| Capability | Status | Notes |
|---|---|---|
| JWT login / register | Yes | Anonymous login; Bearer for APIs |
| Users / roles | Yes | Admin, PM, TeamLead, Member, Stakeholder |
| Permissions | Yes | Role x resource CRUD/Approve |
| Workflows | Yes | Default work-item workflow |
| Projects + dashboard | Yes | Create/update/archive + KPIs |
| WBS hierarchy | Yes | Epic to Sub-task via ParentId |
| Tasks / effort / status | Yes | Full work-item CRUD |
| Comments + mentions | Yes | Collaboration APIs |
| Dependencies FS/SS/FF/SF | Yes | Dependencies APIs |
| Sprints / backlog / poker | Yes | Reorder, assign, vote/reveal |
| Sprint charts | Yes | Burndown, velocity, CFD counts |
| Resources + allocation | Yes | Registry, %, bench |
| Leave (basic) | Yes | Entries + on-leave check |
| Releases + milestones | Yes | Full milestone APIs |
| Risks / issues / CRs | Yes | Including CR templates |
| Documents + Azure Blob | Yes | Upload/download/check-in/out |
| Notifications SMTP/Teams | Yes | Live when enabled |
| Approvals | Yes | Single-approver flow |
| Search + audit | Yes | Global search + history |
| Integrations / AI stub | Yes | Config + AI placeholder |

# 2. BRD Coverage – Not Covered / Partial

| Item | Status | Gap |
|---|---|---|
| Multi-step / parallel approvals | Partial | Single approver only |
| Field-level permissions | Partial | Role x resource only |
| Strict WBS validation | Partial | No hard hierarchy rules |
| Task-level attachments | Missing | Project-level docs only |
| Burnup / 2D sprint chart | Partial | Burndown/velocity/CFD only |
| Custom org dashboards | Missing | Fixed dashboard APIs |
| Email report sharing | Missing | Not implemented |
| External leave sync | Partial | Local leave only |
| ADO/GitHub/Jenkins/etc. | Missing | Config stubs only |
| Real AI features | Missing | Placeholder (BRD undefined) |
| Workflow status history wiring | Partial | Table exists, not fully wired |

# 3. Authentication for UI

## 3.1 Login

POST /api/auth/login with JSON { userName, password } returns token, expiresAt, userId, role.

Send header: Authorization: Bearer <token> on all protected APIs.

## 3.2 Seed users

- admin / Admin@123 → Administrator

- pm / Pm@12345 → ProjectManager

- member / Member@123 → TeamMember

# 4. API Catalog

All endpoints below require Bearer token except login/register.

| Area | Endpoint | Description |
|---|---|---|
| Auth | POST /api/auth/login | Login → JWT |
| Auth | POST /api/auth/register | Register user |
| Users | GET /api/users | List users |
| Users | DELETE /api/users/{id} | Delete (Admin) |
| Permissions | GET/PUT /api/permissions | Permission matrix |
| Workflows | GET/POST /api/workflows | Workflow config |
| Projects | GET/POST/PUT /api/projects | Project CRUD |
| Projects | GET /api/projects/{id}/dashboard | Project dashboard |
| Projects | POST /api/projects/{id}/archive | Archive |
| WorkItems | GET/POST/PUT/DELETE /api/workitems... | WBS / tasks |
| Dependencies | GET/POST/DELETE /api/dependencies... | FS/SS/FF/SF |
| Sprints | GET/POST /api/sprints... | Sprint setup |
| Backlog | POST /api/backlog/reorder | Drag-drop order |
| Backlog | POST /api/backlog/assign-sprint | Sprint assign |
| Backlog | POST /api/backlog/planning-poker... | Planning poker |
| Releases | GET/POST /api/releases... | Release tracking |
| Milestones | GET/POST/PUT/DELETE /api/milestones... | Milestones |
| Resources | GET/POST /api/resources... | Registry + allocate |
| Risks | GET/POST/PATCH /api/risks... | Risk management |
| Issues | GET/POST/PATCH /api/issues... | Issue management |
| ChangeRequests | GET/POST/PATCH /api/changerequests... | CRs + templates |
| Documents | POST /api/documents/upload | Binary → Azure Blob |
| Documents | GET /api/documents/{id}/download | Download file |
| Documents | POST .../checkout\|checkin-file | Version control |
| Collaboration | POST/GET .../comments | Comments/mentions |
| Collaboration | announcements/discussions/feed | Collaboration |
| Notifications | GET /api/notifications | In-app list |
| Notifications | POST .../smtp\|teams\|channels | Live SMTP/Teams |
| Approvals | GET/POST /api/approvals... | Create + decide |
| Dashboards | GET /api/dashboards/... | Reporting + charts |
| Search | GET /api/search?q= | Global search |
| Search | GET /api/search/audit | Audit history |
| Leave | GET/POST/PATCH /api/leave... | Leave calendar |
| Integrations | GET/PUT /api/integrations... | Future-ready + AI |

# 5. How to Develop the UI

## 5.1 Recommended stack

- Angular, React, Vue, or Blazor WASM

- HTTP client with JWT interceptor

- Role-based route/menu guards using login.role

## 5.2 Suggested UI structure

- auth/ – Login

- layout/ – Shell, sidebar, notifications bell

- admin/ – Users, permissions, workflows, integrations

- projects/ – List + hub tabs (overview, backlog, board, sprints, releases, milestones, risks, issues, CRs, docs, team, activity)

- my-work/ – Team dashboard + assigned tasks

- approvals/ – Approval inbox

- search/ – Global search

- shared/ – API client, models, guards, charts

## 5.3 Auth flow

- Call POST /api/auth/login

- Store token, userId, role, fullName

- Attach Bearer token on every request

- On 401 → clear session → redirect to Login

- Show menus by role (Administrator / ProjectManager / TeamMember / Stakeholder)

## 5.4 Build phases (screen → API)

- Phase A – Foundation: Login, Projects, Work items, Users

- Phase B – Planning: Backlog drag-drop, Sprints, Planning poker, Charts

- Phase C – Delivery: Kanban, Dependencies, Documents upload, Comments

- Phase D – Governance: Risks, Issues, CRs, Approvals, Notifications

- Phase E – Insights: Executive/Team dashboards, Global search, Leave

## 5.5 Implementation tips

- Backlog DnD: reorder in UI → POST /api/backlog/reorder with orderedWorkItemIds

- Documents: FormData multipart to POST /api/documents/upload (do not set Content-Type manually)

- WBS tree: load work items → group by parentId → create child with parentId + itemType

- Kanban: columns by WorkItemStatus → PUT /api/workitems/{id}

- Charts: Chart.js/ECharts using GET /api/dashboards/sprint/{id}/charts

- Enable CORS in API if UI runs on another origin (e.g. localhost:4200)

## 5.6 Important enums for UI

- ProjectType: FixedBid, TimeAndMaterial, Internal, Maintenance, Support

- WorkItemType: Epic, Feature, UserStory, Bug, Task, SubTask

- WorkItemStatus: New, Assigned, InProgress, InReview, Testing, Completed, ReOpened, Closed

- DependencyType: FinishToStart, StartToStart, FinishToFinish, StartToFinish

- MilestoneStatus: Planned, InProgress, Achieved, Missed, Cancelled

- ApprovalArea: Requirements, Design, UAT, Release, ChangeRequest

## 5.7 Local run for UI developers

- dotnet run --project src/PMS.API

- Open Swagger at http://localhost:5053/swagger

- Login as admin / Admin@123 and copy token

- If schema changed, delete src/PMS.API/pms.db once and restart

- Configure Smtp / MicrosoftTeams / AzureBlobStorage in appsettings for live features

# 6. User flow hierarchy

Login → JWT → Admin setup → Project setup (resources, releases, milestones, sprints) → WBS + dependencies → Planning → Execution → Governance → Monitoring.

# 7. Summary

Most BRD functional requirements are covered by REST APIs. Build the UI as a SPA consuming these endpoints with JWT. Remaining gaps are advanced multi-step approvals, external connectors beyond SMTP/Teams/Blob, custom org dashboards, and a few polish items.

Markdown source also available at: docs/PMS_Coverage_API_UI_Guide.md
