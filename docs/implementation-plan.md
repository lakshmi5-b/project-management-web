# Implementation plan

Two tracks. **Track F** (frontend) proceeds on today's API. **Track B** (backend additions, see
[api-integration.md](api-integration.md#backend-additions-requested-additive-non-breaking)) runs only if approved,
and only when .NET is available to build and test it.

Each phase ends with: `tsc --noEmit`, `eslint`, unit tests, `next build`, a manual pass against the running API,
a diff review, and an update to `docs/progress.md`. Anything not run is reported as not run.

## Phase 0: unblock (you)
- Install the .NET 10 SDK (or give me a running API URL), so screens can be verified against real data.
- Decide: may I make the additive backend changes A1–A9? (A10–A12 need BRD Q3/Q11 answers first.)
- Approve the architecture (BFF proxy + TanStack Query) and design direction.

## Phase 1: foundation (F)
- Install: shadcn/ui (Radix), lucide-react, sonner, @tanstack/react-query, react-hook-form, zod, date-fns.
- Design tokens in `globals.css`, semantic color map, base shared components.
- BFF proxy route, session cookie, `proxy.ts` gate, login/logout, session-expired handling.
- API client, error model, enum mapping, query keys, users map.
- App shell: sidebar, top bar, breadcrumbs, empty Ctrl+K placeholder that becomes real search in Phase 5.
- Home → "My work" (team dashboard, RPT-04) as the first real data screen.
- Vitest + RTL set up, tests for enums, client, capabilities.
- **Track B**: A1 (register lockdown + admin user endpoints), A2 (reporter).

## Phase 2: projects and work items (F)
- Project list (filters, archived toggle), create/edit dialog (PRJ-01/02), archive, hold toggle.
- Project overview (PRJ-03): stats, upcoming milestones, open risks/issues counts; milestones CRUD.
- Work items: list view with filters, hierarchy tree (WBS-01/02), quick-create and full create (TSK-01/02).
- Detail side panel: inline edit of all fields, status menu limited to the workflow's allowed next statuses,
  assignment, actual hours, comments with @mentions, attachments, dependencies (DEP-01..03), history (audit).
- **Track B**: A3 (workflow enforcement + status history + notifications + audit).

## Phase 3: agile (F)
- Backlog: sprint sections + backlog, drag reorder, drag/menu to sprint, inline story points, capacity bar.
- Create sprint. Start/complete once A4 exists.
- Board: columns from the default workflow, drag between columns with optimistic update and rollback,
  swimlanes (none / assignee / epic), quick filters in URL, keyboard "Move to".
- Sprint report: capacity vs committed, burndown, CFD, velocity. Labeled "current snapshot" until A12.
- Planning poker (needs A5 for multi-user; without it, single-moderator flow only).
- **Track B**: A4, A5.

## Phase 4: governance (F)
- Releases (+ status edit after A8), Risks (register + Red/Upcoming/Closed summary + impact×probability grid),
  Issues (workflow + resolution), Change requests (log, templates, approval status), Approvals (request, decide),
  Documents (repository, categories, search, upload, versions, check-out/in, download).
- **Track B**: A8.

## Phase 5: resources and collaboration (F)
- Resource registry, bench, allocation dialog, leave calendar. Per-project breakdown after A7.
- Announcements, discussions (thread view after A6), activity feed.
- Notifications bell + page, mark read (and read-all after A9).
- Global search (Ctrl+K) across the six record types.
- **Track B**: A6, A7, A9.

## Phase 6: admin and reporting (F)
- Admin: users (create/edit after A1, delete), role permission matrix, workflows (view/create), integrations flags, audit log.
- Dashboards: Executive (RPT-01), PM per-project health table (RPT-03), email share (RPT-02, admin/PM only).
- **Track B**: A10–A12 once BRD Q3/Q10/Q11 are answered.

## Phase 7: quality and release
- Playwright flows per role (admin, pm, member) against the real API; axe checks.
- Responsive pass (1280 / 1024 / 768; mobile read-only views), performance (bundle split per route, virtualize long lists).
- `.env.example`, README run guide, deployment notes, final BRD compliance review.

## Questions for the business (from BRD §13, the ones that change behaviour)
Q3 role matrix · Q4 who closes which item types · Q6 effort logging style · Q7 sprint capacity units ·
Q10 budget / health formulas · Q11 what makes a risk "Red" · SPR-04 meaning of "Two Dimensional" chart ·
ADM-05 whether admins build custom dashboards.
