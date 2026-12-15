# PMS API endpoints

Base: `PMS_API_URL` (dev `http://localhost:5053`). All routes need `Authorization: Bearer <jwt>` except
auth. Verify against `../project-management-platform-api/src/ProjectManagementPlatform.API/Controllers/*.cs` or Swagger before relying on details.

| Area | Method + path | Notes |
|---|---|---|
| Auth | `POST /api/auth/login` | anonymous → `LoginResponse` |
| | `POST /api/auth/register` | Administrator only since backend `78dac35`; the app uses `POST /api/users` instead |
| Users | `GET /api/users?role=&active=&q=`, `GET /api/users/{id}` | filters optional; the app loads the full list and filters client-side |
| | `POST /api/users` | Administrator. `{ userName, email, password, fullName, role }`, 409 if the username exists. Duplicate email isn't checked by the service (DB unique index) |
| | `PUT /api/users/{id}` | Administrator. `{ email, fullName, role }`; 400 for removing your own or the last active admin's Administrator role |
| | `PATCH /api/users/{id}/status` | Administrator. `{ isActive }` |
| | `POST /api/users/{id}/reset-password` | Administrator. `{ password }`, 204 |
| | `DELETE /api/users/{id}` | Administrator. 400 for your own account or the last active Administrator |
| Permissions | `GET /api/permissions`, `GET /api/permissions/role/{role}`, `PUT /api/permissions` | Administrator |
| Workflows | `GET /api/workflows` · `POST /api/workflows` (Administrator) | |
| Projects | `GET /api/projects`, `GET /api/projects/{id}`, `GET /api/projects/{id}/dashboard` | |
| | `POST /api/projects`, `PUT /api/projects/{id}` | |
| | `POST /api/projects/{id}/archive` | Administrator, ProjectManager |
| Work items | `GET /api/workitems/project/{projectId}`, `GET /api/workitems/{id}` | |
| | `POST /api/workitems`, `PUT /api/workitems/{id}` (full replace), `DELETE /api/workitems/{id}` | |
| Dependencies | `GET /api/dependencies/workitem/{workItemId}`, `POST /api/dependencies`, `DELETE /api/dependencies/{id}` | |
| Sprints | `GET /api/sprints/project/{projectId}`, `POST /api/sprints` | no update/start/complete endpoint yet |
| Backlog | `POST /api/backlog/reorder` `{ projectId, orderedWorkItemIds }` | full ordered list |
| | `POST /api/backlog/assign-sprint` `{ workItemId, sprintId? }` | |
| | `POST /api/backlog/planning-poker`, `.../{sessionId}/vote`, `.../{sessionId}/reveal` | |
| Releases | `GET /api/releases/project/{projectId}`, `POST /api/releases` | |
| Milestones | `GET /api/milestones/project/{projectId}`, `.../upcoming`, `GET/PUT/DELETE /api/milestones/{id}`, `POST /api/milestones` | |
| Resources | `GET /api/resources`, `POST /api/resources/allocate` | |
| Risks | `GET /api/risks/project/{projectId}`, `POST /api/risks`, `PATCH /api/risks/{id}/status?status=` | |
| Issues | `GET /api/issues/project/{projectId}`, `POST /api/issues`, `PATCH /api/issues/{id}/status?status=&resolution=` | |
| Change requests | `GET /api/changerequests/project/{projectId}`, `POST /api/changerequests`, `PATCH /api/changerequests/{id}/approval?status=` | |
| | `GET /api/changerequests/templates`, `POST /api/changerequests/templates` | |
| Documents | `GET /api/documents?projectId=&workItemId=&q=&category=`, `GET /api/documents/workitem/{workItemId}` | |
| | `POST /api/documents/upload` (multipart), `GET /api/documents/{id}/download` | |
| | `POST /api/documents/{id}/checkout`, `.../checkin`, `.../checkin-file` (multipart) | |
| Collaboration | `GET/POST /api/collaboration/workitems/{id}/comments` | mentions in body |
| | `GET/POST /api/collaboration/announcements` | |
| | `POST /api/collaboration/discussions`, `GET .../discussions/project/{projectId}`, `POST .../discussions/{id}/messages` | |
| | `GET /api/collaboration/activity-feed` | |
| Notifications | `GET /api/notifications?unreadOnly=`, `POST /api/notifications/{id}/read` | poll for the bell |
| Approvals | `GET /api/approvals/project/{projectId}`, `POST /api/approvals`, `POST /api/approvals/{id}/decide` | single approver |
| Dashboards | `GET /api/dashboards/executive`, `.../project-manager/{projectId}`, `.../team/{userId}`, `.../sprint/{sprintId}/charts` | |
| Search | `GET /api/search?q=`, `GET /api/search/audit?entityType=&entityId=` | |
| Leave | `GET /api/leave/user/{userId}`, `POST /api/leave`, `PATCH /api/leave/{id}/status?status=`, `GET /api/leave/user/{userId}/on-leave` | |
| Integrations | `GET /api/integrations`, `PUT` (Administrator), `GET/PUT /api/integrations/ai` | stubs |

Known backend gaps the UI must work around (from the backend guide): no sprint update/start/complete,
no burnup / "2D" chart data, no custom org dashboards, no email report sharing, single-step approvals,
no "my permissions" endpoint, no server-side paging. Raise these with the backend team rather than
faking them in the UI.
