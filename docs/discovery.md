# Discovery — Aapmor PMT

Date: 10 Dec 2026. Inputs: `Internal_Project_Management_Tool_BRD.docx` (v1.0, 7 Dec 2026),
`project-management-platform-api` (commit 76470a6), `project-management-platform-web` (commit 041cab5).

Related: [requirement-traceability.md](requirement-traceability.md) · [api-integration.md](api-integration.md) ·
[architecture.md](architecture.md) · [implementation-plan.md](implementation-plan.md)

## 1. What exists

### Frontend (`project-management-platform-web`)
- Fresh `create-next-app`: Next.js **16.5.1**, React **19.3.1**, Tailwind **4.3.3**, TypeScript strict,
  `cacheComponents` + `partialPrefetching` on. Only the default starter page exists.
- No UI library, data layer, auth or tests installed. `node_modules` not yet installed.
- `.claude/skills/*` hold design and architecture conventions written **before the backend existed**.
  Several assumptions there don't match the real API (see §4). They will be updated once you approve this plan.
- Brand assets: `public/brand/aapmor-logo*.svg`.

### Backend (`project-management-platform-api`)
- ASP.NET Core **.NET 10** Web API, 3 layers (API / Core / Infrastructure), EF Core.
- SQLite by default (`pms.db`, created with `EnsureCreated`, **no migrations**); SQL Server scripts in `scripts/`.
- JWT bearer auth (HS256, 8h expiry, no refresh token). Role claim = one of
  `Administrator | ProjectManager | TeamLead | TeamMember | Stakeholder`.
- 24 controllers, ~90 endpoints, Swagger at `/swagger`. Full list: [api-integration.md](api-integration.md).
- Seeded users: `admin / Admin@123`, `pm / Pm@12345`, `member / Member@123`. There is no seeded Team Lead or Stakeholder.
- The old `src/PMS.Infrastructure/` copy was removed in backend commit `7e81da3`; projects are now `ProjectManagementPlatform.*`.
- 6 xUnit test files.

### Toolchain on this machine
- Node 24.16 / npm 11.13: OK.
- **`dotnet` is not installed.** I cannot run, build or test the backend here. That blocks real end-to-end verification (see §6).

## 2. How the API behaves (facts the frontend must respect)

| Topic | Behaviour |
|---|---|
| IDs | Everything is a GUID. Projects have **no short key**. |
| Work item code | `TaskCode` = type prefix + per-project sequence (`EPIC-0001`, `TASK-0002`, `BUG-0003`). **Not unique across projects**, so routes must use GUIDs. |
| Enums in responses | Strings (`"InProgress"`, `"FixedBid"`). |
| Enums in requests | **Numbers.** No `JsonStringEnumConverter` is registered, so `"itemType": 5` works and `"Task"` returns 400. Query-string enums accept either. |
| Pagination | None. Every list returns everything. |
| Errors | `{ message }` with 400/403/404/409. 401 when the token is missing or expired. |
| Names | Most DTOs return only user IDs (`authorId`, `ownerId`, `createdById`). The UI has to resolve names from `GET /api/users`. |
| Work item update | `PUT` replaces every field. There's no PATCH, so the client sends the whole object. |
| CORS | Not configured. A browser on another origin can't call the API directly. |

## 3. Gaps that affect functionality (backend)

These come from reading the service code, not the README. The README says more is done than really is.

1. **Workflow rules are not enforced.** `WorkflowService.CanTransitionAsync` exists but nothing calls it.
   `PUT /api/workitems/{id}` accepts any status from any user. The seeded "Team Lead closes" and
   "approval required" flags have no effect (TSK-06/07/08, APR-02).
2. **Permissions are not enforced.** `RolePermissions` can be edited (admin) but no endpoint checks them.
   Only five endpoints have role attributes (archive project, delete user, permissions, workflow create, integrations).
3. **No project membership or data isolation.** Every authenticated user can read and change every project.
   A Stakeholder can edit work items.
4. **Status history is never written** and there's no endpoint to read it (TSK-07).
5. **Notifications for assignment, status change, due dates, new risks and delays are never generated** (NTF-01).
   Only mentions, approval requests and document checkouts create them.
6. **Work item updates aren't audited** (AUD-01). Only comments, approvals, CRs, deps, docs and backlog reorder are.
7. **Reporter** is accepted on create but missing from `WorkItemDto` and from update (TSK-01).
8. **Sprint has no update, start or complete**. Release, risk and issue have no field edit
   (only status for risk and issue, nothing for release).
9. **Planning poker has no GET**, so other participants can't see a session's state (SPR-05).
10. **Discussions have no "get messages" endpoint.** You can post into a thread but not read it (COL-04).
11. **Resource → project breakdown missing.** `ResourceDto` has only a total %. There's no way to show
    "50% A / 50% B" (RES-03, RES-06), and no endpoint to edit skills, department or other profile fields (RES-01).
12. **Sprint charts are snapshots, not history.** The burndown "actual" line is the same value on every day,
    CFD is current counts only, velocity covers one sprint, burnup and the sprint report don't exist (SPR-04).
13. ~~**No admin user creation.**~~ Fixed in backend `78dac35`: `POST/PUT /api/users`, reset password, and status (ADM-01).
14. **Workflows**: create and list only. No edit, delete or activate (ADM-03).
15. **No "my approvals" query.** Approvals are listed per project only.

## 4. Conflicts

### BRD ↔ BRD
| # | Conflict | Recommendation |
|---|---|---|
| C1 | §7.2 PRJ-02 lists 5 project types (incl. Maintenance), §8 says 4. | Use the backend's 5. Maintenance can be hidden later if business says so. |
| C2 | TSK-06 sequence has no "Assigned"; §8 has "Assigned" but no "Re-open". | Backend has both (8 statuses). Use backend + workflow config. |
| C3 | WBS-01 "User Story/Bug → Sub task Task → task" is garbled. | Use `Epic → Feature → Story/Bug → Task → Sub-task` (matches backend enum and skills). |

### BRD ↔ backend
| # | Conflict | Recommendation |
|---|---|---|
| C4 | RSK-03 "Red Risks". Backend risk statuses are `Open / Upcoming / Closed`. | Show Open as the red bucket for now. Confirm with business (BRD Q11). |
| C5 | TSK-04 "log effort". Backend has only an `ActualHours` number, with no log entries, dates or author. | Phase 1: edit Actual Hours directly. Effort log entries need a backend table (BRD Q6). |
| C6 | ADM-05 "create dashboards". Backend has fixed dashboards only. | Ship the fixed Exec/PM/Team dashboards. Treat custom dashboards as a clarification item. |
| C7 | SPR-04 "Two Dimensional" chart. Undefined. | Ask business. Not built until defined. |

### Frontend skills ↔ backend (skills will be corrected)
| # | Skill assumption | Reality |
|---|---|---|
| C8 | Human URL keys (`/projects/PMT`, `PMT-123`) | No project key; task codes collide across projects. Use GUIDs in URLs and show `TaskCode` in the UI. |
| C9 | LexoRank reorder `{key, beforeKey, afterKey}` | Backend takes the full ordered ID list for the project. |
| C10 | Backend returns per-project effective permissions | No such endpoint. The frontend derives UI capabilities from the role claim (presentation only). |
| C11 | MSW mocks for development | You asked for no fake data. MSW only in automated tests, never in the running app. |
| C12 | Writes through Server Functions + per-entity cache tags | Most screens are interactive (board, backlog, detail panel). See architecture: BFF proxy + TanStack Query. |

## 5. Security findings (backend)

Ranked by severity. None are fixed. These are recommendations.

| # | Severity | Finding |
|---|---|---|
| S1 | ~~Critical~~ Fixed | `POST /api/auth/register` was anonymous and accepted `role`. Since backend `78dac35` it requires the Administrator role. |
| S2 | **High** | No authorization beyond "logged in" on most endpoints (see §3.2–3.3). Any user can delete work items, approve CRs, change project budgets, read every project. |
| S3 | **High** | `POST /api/notifications/smtp/send` lets any user send arbitrary email from the company sender, once SMTP is enabled. |
| S4 | High | JWT signing key is committed in `appsettings.json` and also hard-coded as a fallback in `Program.cs` and `AuthService.cs`. |
| S5 | Medium | Document download, search and audit return data for every project to every user. |
| S6 | Medium | No login rate limiting or lockout. |
| S7 | Medium | File upload: 50 MB limit but no file-type allow-list. |
| S8 | Low | `GET /api/dashboards/team/{userId}` shows any user's workload to anyone. |

Frontend mitigations I will apply regardless: JWT kept in an **httpOnly cookie** (never in JS or localStorage),
same-origin BFF proxy with Origin check on writes, no `dangerouslySetInnerHTML` on user content, role-aware UI.
But **the frontend can't fix S1–S3**. Hiding buttons is not security.

## 6. Risks and blockers

| # | Type | Item | Impact |
|---|---|---|---|
| B1 | **Blocker** | .NET SDK not installed | I can't run the API to verify any screen end to end, or build/test backend fixes. Need .NET 10 SDK installed, or a running API URL I can use. |
| B2 | Decision | Am I allowed to change the backend? | Gaps in §3 make TSK-06/07/08, NTF-01, SPR-04/05, COL-04, RES-03/06 impossible to finish from the frontend alone. |
| R1 | Risk | `EnsureCreated` without migrations | New tables or columns need either the existing additive patch hook in `DbSeeder` or deleting `pms.db` (loses dev data). Prod SQL Server needs scripts. |
| R2 | Risk | No pagination | Fine at internal scale (hundreds of items per project). Becomes a problem at thousands. |
| R3 | Risk | BRD open questions Q1–Q24 | Role matrix (Q3), closure rules (Q4), red-risk definition (Q11) and dashboard formulas (Q10) affect behaviour. I'll build to config and flag each one. |
| R4 | Risk | JWT 8h, no refresh | Users get logged out mid-day. The UI will handle it cleanly (redirect back to the same page after login). |
