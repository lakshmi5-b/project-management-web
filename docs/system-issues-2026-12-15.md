# PMT system audit (15 Dec 2026)

Read-only review of backend `main` (`12f1756`) and frontend `baseui_setup` (`595c4c6`). Code was
read, not run, except where noted. Items marked ✔ were re-checked by hand against the code.
"BE" = backend (project-management-platform-api), "FE" = frontend (project-management-platform-web).

## 1. Fix now: security

| # | Issue | Where | Impact | Fix |
|---|---|---|---|---|
| S1 ✔ | **Any project member can download any file on the server** | BE `DocumentService.cs:55,62` accepts a client `FilePath`; `AzureBlobStorageService.cs:90-106` opens plain and `local://..\` paths as-is | A team member sets the path to `appsettings.Development.json` (DB and email passwords) and downloads it | Never accept file paths from clients; resolve and require paths inside the upload folder |
| S2 | Same path trick lets a PM **delete arbitrary files** | BE `AzureBlobStorageService.cs:122-127` via `DELETE /documents/{id}` | Server files deleted | Same path check |
| S3 ✔ | **JWT signing key is public** | BE `appsettings.json:16` and fallback in `Program.cs:53` | Anyone with repo access can forge an Administrator token (unless production overrides `Jwt__Key`; confirm) | Remove both; fail startup without a strong key; set it in Azure config |
| S4 ✔ | **Live secrets in git** | BE `appsettings.Development.json` (Azure SQL admin, Gmail app password) | Anyone with repo access reaches the team database | Rotate both passwords now; move to Key Vault / user-secrets; purge history |
| S5 ✔ | **Anyone can change anyone's email**, then receive their password-reset email | BE `LeaveController.cs:33-41` takes any `UserId`; `LeaveService.cs:49-50` overwrites `user.Email` | Account takeover, including Administrator | Force the caller's own id; remove the email update from leave |
| S6 ✔ | **Any project manager can edit, archive or delete any project** (and make themselves its manager) | BE `ProjectsController.cs` PUT/archive/DELETE check role only; `ProjectService.UpdateAsync` has no access check | Data loss / takeover across projects | Require Admin or this project's manager |
| S7 ✔ | **Activity feed shows every project's activity to everyone** | BE `CollaborationService.cs:242-246` ignores projectId | Comments and approvals leak across projects and to clients | Store ProjectId on activity; filter by accessible projects |
| S8 | **Global search and audit ignore project access** | BE `SearchService.cs:16-80`, `AuditService.cs:29-48` | Titles, descriptions, risks, user emails from any project | Filter by accessible projects; audit Admin-only |
| S9 | Default admin/PM/member passwords seeded into **any empty database** | BE `DbSeeder.cs:20-21,170-192` | Known logins on a fresh production DB | Seed only in Development or force password change |
| S10 | Email/Teams **send endpoints open to every user** | BE `NotificationsController.cs:28-82` | Phishing from the company sender | Admin only, or remove |
| S11 | Requester can **approve their own request**; decisions can be flipped | BE `ApprovalService.cs:23-33,52` | Approval gates meaningless | Approver ≠ requester; decide only while Pending |
| S12 | Membership is checked, **project role is not**: stakeholders/members can approve CRs, HR can write everywhere | BE controllers using only `ForbidIfNoProjectAccessAsync` | Clients changing delivery data | Check per-project role for writes; HR read-only |
| S13 | No login throttling, weak password rules, plaintext passwords emailed | BE `AuthService.cs:26-47`, `UserService.cs` | Brute force, password exposure | Rate limit + lockout, min length, reset links |
| S14 | Smaller gaps: planning-poker vote/reveal and some deletes skip project checks; leave visible to all; notification mark-read not owner-checked; Swagger on in all environments | BE (see controllers) | Cross-project tampering | Add the standard project/owner check |

## 2. Fix next: wrong data and crashes

| # | Issue | Where | Impact | Fix |
|---|---|---|---|---|
| D1 ✔ | **Project progress is `100 − open items`** | BE `ProjectService.cs:144` | 40 open of 200 shows 60%; over-budget shows 100% | done ÷ total × 100 |
| D2 ✔ | **Status history never recorded** → burndown/CFD/velocity fake | BE `DashboardService.cs:94-111` | Sprint charts misleading | Write history on every status change; build charts from it |
| D3 ✔ | **Risk/issue/CR codes repeat** after a delete (count + 1); work item key repeats if the highest item is deleted | BE `RiskRepository.cs:41`, `IssueRepository.cs:41`, `ChangeRequestService.cs:35`, `WorkItemRepository.cs:78` | Duplicate codes | Per-project counter + unique index |
| D4 | Approvals saved 3× as notifications; approval create can 500 after saving (retries duplicate) | BE `NotificationService.cs:65-76`, `ApprovalService.cs:35-38` | Triple notifications, duplicate approvals | One in-app row; best-effort queued notify |
| D5 | Bad ids / long text → **500 errors** (no global error handler) | BE many services | Crashes instead of clear messages | Validate existence; map DB errors to 400/409 |
| D6 | **User delete 500s** for nearly any real user | BE `UserRepository.cs:62` | Can't delete; orphans when it works | 409 with "deactivate instead" |
| D7 | **No input validation**: end before start, negatives, cross-project parent/sprint/release, cycles | BE create/update services | Corrupt data | Validators on all requests |
| D8 | **Project delete not atomic** | BE `ProjectRepository.cs:116-199` | Half-deleted projects; blob files left | Transaction + blob cleanup |
| D9 | Utilization sums % (5 people = 500%); allocation ignores dates; bench flag stale | BE `ProjectRepository.cs:212`, `DashboardService.cs:24-25`, `ResourceService.cs` | Wrong utilization everywhere | Date-aware averages; derived bench |
| D10 | Health/variance/on-time ignore finished projects and resolved issues | BE `DashboardService.cs:20-45` | Completed projects "At risk" forever | Exclude completed; complete status split |
| D11 | Workflow rules not enforced by the API (incl. approval gate) | BE `WorkItemService.cs:74` (`CanTransitionAsync` unused) | Any client can skip steps | Enforce on update |
| D12 | Timestamps sent without UTC marker; "today" uses UTC date | BE JSON settings, `LeaveService.cs:115` | Times 5.5 h off in IST; date off before 05:30 | UTC converter; DateOnly for dates |
| D13 | Backlog reorder of a filtered list collides; leave availability only set at decision time | BE `BacklogService.cs:21`, `LeaveService.cs:115-119` | Wrong order; wrong availability | Reorder whole list; derive availability from dates |

## 3. Frontend fixes (small, can start now)

| # | Issue | Where | Impact | Fix |
|---|---|---|---|---|
| F1 ✔ | **Project links from search and notifications 404** | FE `search/api.ts:33`, `notifications/api.ts:60`; no `projects/[projectId]/page.tsx` | Clicking a project shows "not found" | Add a page that redirects to `/summary` |
| F2 ✔ | Team members/leads see **Cancel leave** but get 403 | FE `resources-view.tsx:363` vs BE `LeaveController.cs:51` | Error every time | Hide, or add a backend self-cancel |
| F3 | Leads see **Delete** on work items; members can remove dependencies; stakeholders see Dashboards: all 403 | FE `capabilities.ts:52,59,99` | Confusing errors | Align capabilities with backend roles |
| F4 | **HR role missing** in the frontend; editing an HR user fails silently | FE `enums.ts`, `capabilities.ts`, `user-dialogs.tsx:279` | HR users broken in admin and role checks | Add HR |
| F5 | Bulk edits can roll each other back on one failure; edits overwrite other users' changes (full PUT from a stale copy) | FE `bulk-actions.tsx:53`, `work-items/api.ts:118-171` | Lost or wrongly reverted changes | Per-row rollback + invalidate; refetch before PUT (or backend PATCH/ETag) |
| F6 | Unhandled promise rejections in ~25 dialogs on any API error | FE e.g. `approvals-view.tsx:212`, `risks-view.tsx:317` | Console errors, dev error overlay | try/catch or `mutate` callbacks |
| F7 | Approver picker lists people who aren't project members | FE `approvals-view.tsx:253`, `transition.tsx:89` | Approvals stuck with someone who can't see them | Pick from project members (after Members page) |
| F8 | Small: missing error states (comments, home tiles), leave notifications unlabeled and unlinked, document list stale after attaching, backlog drag can report wrongly | FE various | Polish | As listed in the frontend review |

Frontend security is in good shape: the token stays in an httpOnly cookie, the proxy only forwards to
the configured API with path checks and same-origin writes, login redirects are safe, rich text is
sanitized.

## Suggested order

1. **Today:** S4 (rotate passwords), S3 (JWT key), S1/S2 (file paths), S5 (leave email), S6 (project
   edits). Each is small; S4 needs whoever manages Azure.
2. **This week:** S7–S12, D1, D3, D5, D11, and frontend F1–F4.
3. **Next:** status history and charts (D2), validation (D7), dashboards (D9–D10), the rest.
