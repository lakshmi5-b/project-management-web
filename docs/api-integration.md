# API integration matrix

Source of truth: controllers in `project-management-platform-api/src/ProjectManagementPlatform.API/Controllers`.
All routes are prefixed with `/api`. Auth column: **Anon** = no token, **JWT** = any logged-in user, **Role** = role attribute on the endpoint.
Frontend integration is **Planned** for every row until a phase ships it. Phase numbers refer to [implementation-plan.md](implementation-plan.md).

Request enums are **numeric** (see discovery §2). The frontend keeps one mapping table in `src/lib/api/enums.ts`.

## Auth & users
| Module | Method | Endpoint | Auth | Frontend integration | Phase |
|---|---|---|---|---|---|
| Auth | POST | `/auth/login` | Anon | Login form → BFF sets httpOnly cookie | 1 |
| Auth | POST | `/auth/register` | Anon ⚠ S1 | **Not used by the UI.** Admin onboarding waits for a secured endpoint | — |
| Users | GET | `/users` | JWT | User directory, pickers, ID→name resolution (cached) | 1 |
| Users | GET | `/users/{id}` | JWT | Profile popover | 2 |
| Users | DELETE | `/users/{id}` | Administrator | Admin › Users | 6 |

## Projects & milestones
| Module | Method | Endpoint | Auth | Frontend integration | Phase |
|---|---|---|---|---|---|
| Projects | GET | `/projects?includeArchived=` | JWT | Project list, switcher | 2 |
| Projects | GET | `/projects/{id}` | JWT | Project header / settings | 2 |
| Projects | GET | `/projects/{id}/dashboard` | JWT | Project overview (PRJ-03) | 2 |
| Projects | POST | `/projects` | JWT | Create project dialog | 2 |
| Projects | PUT | `/projects/{id}` | JWT | Project settings, hold toggle, status | 2 |
| Projects | POST | `/projects/{id}/archive` | Administrator, ProjectManager | Settings › Archive | 2 |
| Projects | DELETE | `/projects/{id}` | Administrator, ProjectManager | Projects list › row menu › Delete (archive is offered first) | 2 |
| Members | GET | `/projects/{id}/members` | Project access | Project › Members | 2 |
| Members | POST | `/projects/{id}/members` (`projectRole` sent as UserRole number) | Administrator, or that project's PM | Members › Add people | 2 |
| Members | PUT | `/projects/{id}/members/{userId}` | Administrator, or that project's PM | Members › role select | 2 |
| Members | DELETE | `/projects/{id}/members/{userId}` (refused for the project's PM) | Administrator, or that project's PM | Members › Remove | 2 |
| Milestones | GET | `/milestones/project/{projectId}` | JWT | Milestones list | 2 |
| Milestones | GET | `/milestones/project/{projectId}/upcoming?take=` | JWT | Overview widget | 2 |
| Milestones | GET | `/milestones/{id}` | JWT | Edit dialog | 2 |
| Milestones | POST / PUT / DELETE | `/milestones`, `/milestones/{id}` | JWT | Milestone CRUD | 2 |

## Work items, backlog, dependencies, collaboration on items
| Module | Method | Endpoint | Auth | Frontend integration | Phase |
|---|---|---|---|---|---|
| Work items | GET | `/workitems/project/{projectId}` | JWT | Backlog, board, tree, list (single fetch, filtered client-side) | 2 |
| Work items | GET | `/workitems/{id}` | JWT | Detail panel | 2 |
| Work items | POST | `/workitems` | JWT | Quick create + full create dialog | 2 |
| Work items | PUT | `/workitems/{id}` | JWT | Inline field edits, status change, drag on board (full-object PUT) | 2 |
| Work items | DELETE | `/workitems/{id}` | JWT | Detail › Delete (confirm) | 2 |
| Backlog | POST | `/backlog/reorder` | JWT | Backlog drag reorder (full ordered ID list) | 3 |
| Backlog | POST | `/backlog/assign-sprint` | JWT | Drag between sprint/backlog, "Move to sprint" | 3 |
| Backlog | POST | `/backlog/planning-poker` | JWT | Start session | 3 |
| Backlog | POST | `/backlog/planning-poker/{id}/vote` | JWT | Vote | 3 |
| Backlog | POST | `/backlog/planning-poker/{id}/reveal` | JWT | Reveal (sets story points) | 3 |
| Dependencies | GET | `/dependencies/workitem/{id}` | JWT | Detail › Dependencies | 2 |
| Dependencies | POST / DELETE | `/dependencies`, `/dependencies/{id}` | JWT | Link / unlink | 2 |
| Comments | GET / POST | `/collaboration/workitems/{id}/comments` | JWT | Detail › Comments with @mentions | 2 |
| Attachments | GET | `/documents/workitem/{id}` | JWT | Detail › Attachments | 2 |
| Attachments | POST | `/documents/upload` (multipart, `workItemId`, category=Attachment) | JWT | Drop zone on detail | 2 |

## Sprints, releases, charts
| Module | Method | Endpoint | Auth | Frontend integration | Phase |
|---|---|---|---|---|---|
| Sprints | GET | `/sprints/project/{projectId}` | JWT | Backlog sections, board sprint picker | 3 |
| Sprints | POST | `/sprints` | JWT | Create sprint dialog | 3 |
| Charts | GET | `/dashboards/sprint/{sprintId}/charts` | JWT | Sprint report: capacity, burndown, CFD, velocity (with "snapshot" caveat) | 3 |
| Releases | GET / POST | `/releases/project/{projectId}`, `/releases` | JWT | Releases tab | 4 |

## Governance
| Module | Method | Endpoint | Auth | Frontend integration | Phase |
|---|---|---|---|---|---|
| Risks | GET / POST | `/risks/project/{projectId}`, `/risks` | JWT | Risk register + Red/Upcoming/Closed summary | 4 |
| Risks | PATCH | `/risks/{id}/status?status=` | JWT | Status menu | 4 |
| Issues | GET / POST | `/issues/project/{projectId}`, `/issues` | JWT | Issue list | 4 |
| Issues | PATCH | `/issues/{id}/status?status=&resolution=` | JWT | Status + resolution dialog | 4 |
| Change requests | GET / POST | `/changerequests/project/{projectId}`, `/changerequests` | JWT | CR log, create from template | 4 |
| Change requests | PATCH | `/changerequests/{id}/approval?status=` | JWT | Submit / approve / reject | 4 |
| CR templates | GET / POST | `/changerequests/templates` | JWT | Template picker, "Save as template" | 4 |
| Approvals | GET / POST | `/approvals/project/{projectId}`, `/approvals` | JWT | Approvals tab, request approval | 4 |
| Approvals | POST | `/approvals/{id}/decide` | JWT (approver only, 403 otherwise) | Approve / reject / return | 4 |
| Documents | GET | `/documents?projectId=&q=&category=` | JWT | Repository list + search | 4 |
| Documents | POST | `/documents/upload` | JWT | Upload | 4 |
| Documents | GET | `/documents/{id}/download` | JWT | Download (streamed through BFF) | 4 |
| Documents | POST | `/documents/{id}/checkout`, `/{id}/checkin-file` | JWT | Check out / check in new version | 4 |
| Documents | POST | `/documents` (metadata only), `/{id}/checkin` (path only) | JWT | **Not used**: legacy, no binary | — |

## Resources & leave
| Module | Method | Endpoint | Auth | Frontend integration | Phase |
|---|---|---|---|---|---|
| Resources | GET | `/resources` | JWT | Registry, bench filter, utilisation | 5 |
| Resources | POST | `/resources/allocate` | JWT | Allocate to project dialog | 5 |
| Leave | GET / POST | `/leave/user/{userId}`, `/leave` (body includes required-in-UI `approverId`) | JWT (any user) | My leave; request leave naming one approver, who alone is notified and emailed. Shows "Waiting for {approverName}" | 5 |
| Leave | GET | `/leave/pending/mine` | JWT (any user) | To review: requests naming me as approver; Admin/HR get every pending request. Merged with `/leave/pending` for PMs (undesignated or addressed to them) | 5 |
| Leave | GET | `/leave/pending`, `/leave?status=` | Admin, PM, HR | To review also lists older requests with no approver; All leave | 5 |
| Leave | PATCH / DELETE | `/leave/{id}/status` (body `{ status, reason }`), `/leave/{id}` | Decide: the named approver, or Admin/PM/HR. Delete: Admin/PM/HR | Approve, reject, cancel with a reason; delete | 5 |
| Leave | GET | `/leave/user/{userId}/on-leave?date=` | JWT | "On leave" badge | 5 |

## Collaboration, notifications, search, audit
| Module | Method | Endpoint | Auth | Frontend integration | Phase |
|---|---|---|---|---|---|
| Announcements | GET / POST | `/collaboration/announcements?projectId=` | JWT | Home + project announcements | 5 |
| Discussions | GET / POST | `/collaboration/discussions/project/{id}`, `/collaboration/discussions` | JWT | Discussion list | 5 |
| Discussions | GET / POST | `/collaboration/discussions/{id}/messages` | JWT | Read the thread (oldest first after sorting); POST returns the saved message | 5 |
| Activity | GET | `/collaboration/activity-feed?projectId=&take=` | JWT | Activity feed | 5 |
| Notifications | GET | `/notifications?unreadOnly=` | JWT | Bell + panel (poll every 60s, paused when tab hidden) | 5 |
| Notifications | POST | `/notifications/{id}/read` | JWT | Mark read | 5 |
| Notifications | POST | `/notifications/smtp/send` | JWT ⚠ S3 | Report share by email (admin/PM UI only; needs backend gating) | 6 |
| Notifications | POST | `/notifications/smtp/notify`, `/teams/send`, `/channels/notify` | JWT | **Not used**: server-to-server style | — |
| Search | GET | `/search?q=` | JWT | Ctrl+K palette, debounced 250ms | 5 |
| Audit | GET | `/search/audit?entityType=&entityId=&take=` | JWT | History tab on entities, admin audit log | 2/6 |

## Dashboards & admin
| Module | Method | Endpoint | Auth | Frontend integration | Phase |
|---|---|---|---|---|---|
| Dashboards | GET | `/dashboards/executive` | JWT | Home (Admin / PM / Stakeholder) | 6 |
| Dashboards | GET | `/dashboards/project-manager/{projectId}` | JWT | PM home: one row per project | 6 |
| Dashboards | GET | `/dashboards/team/{userId}` | JWT | "My work" home (own user only) | 2 |
| Permissions | GET / PUT | `/permissions`, `/permissions/role/{role}` | Administrator | Admin › Roles matrix | 6 |
| Workflows | GET | `/workflows` | JWT | Board columns, allowed status moves in UI | 2 |
| Workflows | POST | `/workflows` | Administrator | Admin › Workflows (create) | 6 |
| Integrations | GET / PUT | `/integrations` | JWT / Administrator | Admin › Integrations (enable flags; "future-ready") | 6 |
| AI | GET / PUT | `/integrations/ai` | JWT / Administrator | Not surfaced (AI-01 out of scope) | — |

## Backend additions requested (additive, non-breaking)

Ordered by value. None are implemented. Each needs your approval, and someone able to build and run .NET.

| # | Change | Unblocks |
|---|---|---|
| A1 | Lock `/auth/register` to Administrator (or disable), add `POST /users` (admin), `PUT /users/{id}` (name, email, role, isActive) | ADM-01, S1 |
| A2 | Add `reporterId`, `reporterName`, `createdAt`, `updatedAt` to `WorkItemDto`; `reporterId` on update | TSK-01 |
| A3 | Enforce workflow on status change in `WorkItemService.UpdateAsync` (call `CanTransitionAsync` with the caller's role), write `WorkflowStatusHistory`, audit the change, notify assignee on assign/status change. Add `GET /workitems/{id}/history` | TSK-06/07/08, NTF-01, AUD-01 |
| A4 | Sprint `PUT /sprints/{id}`, `POST /sprints/{id}/start`, `POST /sprints/{id}/complete` (move unfinished items to backlog or a target sprint) | SPR-01/02 |
| A5 | `GET /backlog/planning-poker/{id}`, `GET /backlog/planning-poker?workItemId=` | SPR-05 |
| A6 | `GET /collaboration/discussions/{id}/messages`: **done**, live on Azure since 15 Dec 2026 | COL-04 |
| A7 | `allocations: [{ projectId, projectName, percent, startDate, endDate }]` on `ResourceDto`; `PUT /resources/{id}` for profile fields | RES-01/03/06 |
| A8 | `PUT /releases/{id}` (status, deployment status, production date); `PUT /risks/{id}`, `PUT /issues/{id}` for field edits | REL-02, RSK-01, ISS-01 |
| A9 | `POST /notifications/read-all`; gate `smtp/send` to Admin/PM | NTF, S3 |
| A10 | Role checks on mutating endpoints, per a role matrix you confirm (BRD Q3) | S2, RPT-05, ADM-04 |
| A11 | Project membership + filtering reads by membership | Data isolation, S5 |
| A12 | Daily sprint snapshots (or derive from A3 history) for real burndown/burnup/CFD; velocity across last N sprints | SPR-04 |

## Project access and deletes (API build with project membership)

- `GET /projects` returns only projects the user is a member of (Administrator and HR see all). The list trusts it; an empty list says "You aren't on any projects yet".
- Every project screen sits inside `ProjectAccessGuard` (`features/projects/project-access.tsx`): a 403/404 on `GET /projects/{id}` drops that project's cached data, shows a toast and returns to `/projects`. A 403 on any other query shows one toast and re-checks the project.
- Deletes are shown only to Administrator and ProjectManager (`record.delete`, `workitem.delete`), leave delete also to HR (`leave.manage`). Each asks for confirmation. Covered: projects, work items, sprints (backlog header), releases, milestones, documents, approvals, risks, issues, change requests, dependencies, comments, discussions, discussion messages, announcements, leave.
