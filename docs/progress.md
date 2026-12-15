# Progress

Last updated: 10 Dec 2026. Scope: frontend only, built on the existing API. No backend changes were made.

## Screens

| Area | Route | BRD | State |
|---|---|---|---|
| Sign in / sign out, expired session | `/login` | AUTH | Done |
| App shell: sidebar, project switcher, search (Ctrl+K), Create, notifications bell, user menu | all | — | Done |
| For you (my work, announcements, activity) | `/` | DSH-03 | Done |
| Projects list, create, edit, archive | `/projects` | PRJ-01/02/06 | Done |
| Project summary: progress, budget, health, status and type breakdown, active sprint, milestones, activity | `/projects/:id/summary` | PRJ-03/04, DSH-02 | Done |
| Backlog: drag to rank, drag between sprints, inline create, story points, capacity, create sprint, planning poker | `/projects/:id/backlog` | SPR-01/03/05/06 | Done, see limits |
| Board: workflow columns, drag and drop with transition rules and approval gate, swimlanes, quick filters, keyboard move | `/projects/:id/board` | TSK-06/07 | Done |
| All work: sortable list and hierarchy tree, filters in the URL | `/projects/:id/items` | TSK-01..10, WBS-01 | Done |
| Work item detail (panel and full page): inline edit, status, children, dependencies, attachments, comments with @mentions, history, time logging | `?item=` / `/items/:id` | TSK, WBS, COL-01 | Done, see limits |
| Sprint reports: capacity, burndown, status breakdown, velocity, table view for each chart | `/projects/:id/sprints` | SPR-07 | Done, see limits |
| Releases and milestones | `/projects/:id/releases` | REL-01..03, PRJ-04 | Done, see limits |
| Approvals (project, and a cross-project inbox) | `/projects/:id/approvals`, `/approvals` | APR-01..03 | Done |
| Risks: register, Open/Upcoming/Closed, impact × probability matrix | `/projects/:id/risks` | RSK-01..03 | Done |
| Issues: log, status, resolution | `/projects/:id/issues` | ISS-01..03 | Done |
| Change requests: log, approval path, templates | `/projects/:id/change-requests` | CR-01..03 | Done |
| Documents: upload, search, category, check-out/check-in, versions, download | `/documents`, `/projects/:id/documents` | DOC-01..05 | Done |
| Discussions: topics, threads (oldest first), replies, link to a thread with `?thread=` | `/projects/:id/discussions` | COL-03 | Done |
| Activity stream | `/projects/:id/activity` | COL-04 | Done |
| Project settings: details, hold/resume, archive, workflow | `/projects/:id/settings` | PRJ-02/05/06 | Done |
| Dashboards: executive figures and project health | `/dashboards` | DSH-01/02 | Done |
| Resources: registry, bench, over-allocation, allocate, leave | `/resources` | RES-01..04 | Done |
| Leave: request, review queue (approve / reject with reason), all leave with status filter, cancel, delete; HR role; sidebar count of pending requests | `/leave` | RES-05 | Done |
| Announcements | `/announcements` | COL-02 | Done |
| Notifications | `/notifications` | NOT-01..03 | Partial: no preferences |
| Search results | `/search` | SRC-01 | Done |
| Admin: users, roles and permissions, workflows, integrations, audit log | `/admin/*` | ADM-01..05 | Partial, see limits |

## Limits caused by the current API

Each limit is also shown in the UI where it applies.

- Sprints never leave "Planned" on the server; there's no start or complete endpoint. The UI works out
  active and closed sprints from their dates. Unfinished items from a past sprint go back to the backlog.
- Burndown: the server returns today's remaining hours for every day. The chart shows the ideal line
  and a single "remaining today" point, not a made-up trend. "Cumulative flow" is a snapshot of current
  status counts.
- Workflow rules, role limits and approval gates are stored but not enforced by the API. The UI enforces
  them using the server's workflow definition and approval records.
- Planning poker has no "get session" endpoint, so a session lives only in the dialog that started it.
- Releases can't be updated (status, deployment). Workflows can only be added, not edited.
- Admins add users with a password they set and pass on themselves; there are no email invites. The
  form checks for a duplicate email first, because the API would otherwise fail on the database index
  with a generic error. Role changes and password resets apply from the user's next sign-in.
- Admins can deactivate and reactivate users (`PATCH /api/users/{id}/status`). The UI blocks the
  same cases the server does: your own account, and the last active Administrator. A deactivated
  user can't sign in and drops out of assignee pickers, but a session they already have stays valid
  until its token expires (up to 8 hours). Live on Azure since the 11 Dec 2026 deployment.
- Role permissions saved in Admin aren't checked by the API on each request yet.
- Work item history: the server only logs comments and attachments, not field changes.
- No server pagination: lists load in full. The All work list renders 100 rows at a time.

## Verification

Run on 10 Dec 2026:

- `tsc --noEmit`: passes.
- `eslint src`: passes, no warnings.
- `vitest run`: 10 files, 41 tests pass. They cover enum mapping, workflow transition rules, WBS
  hierarchy, sprint phase, role capabilities, the approval gate, quick filters, risk score, the API client
  (errors, 401 redirect, offline) and the error state component.
- `next build`: passes. All 34 routes compile.

Not run:

- Anything against the real API. The .NET 10 SDK isn't installed on this machine, so no screen has been
  checked with live data, and there are no end-to-end (Playwright) tests yet.
- Accessibility audit with a screen reader, and responsive checks on real devices.

## Next steps

1. Install the .NET 10 SDK, run the API, and click through every screen with the three seeded roles.
2. Add Playwright end-to-end tests for sign-in, create item, board drag, backlog planning and approvals.
3. Agree the backend additions A1–A12 in `api-integration.md` to remove the limits above.
