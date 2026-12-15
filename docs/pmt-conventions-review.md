# Does the app follow standard project-management-tool conventions?

Reviewed 11 Dec 2026 against how established tools (Jira, Azure Boards, Linear, YouTrack) model
projects and work, **not** against the BRD. Covers the frontend (branch `feature/ui-enhancements`) and
the backend it depends on (`project-management-platform-api`, `ProjectManagementPlatform.*`).

**Verdict:** the overall shape is right (projects, a work hierarchy, backlog, sprints, board, releases,
comments, attachments, roles). But several core conventions are off in ways users of Jira or Azure
Boards will notice on day one, and most of them live in the backend data model. Fix the "Must fix"
items before more UI polish, because the UI is built on top of them.

## What already matches standard tools

| Area | How it works here | Standard? |
|---|---|---|
| Project → work items | Every item belongs to one project | Yes |
| Hierarchy | Epic → Feature → User story / Bug → Task → Sub-task, linked by parent | Yes, close to Azure Boards (Epic → Feature → Story → Task) |
| Backlog | One ranked list per project, drag to reorder, drag into sprints | Yes |
| Sprints | Name, goal, start/end, capacity, items assigned to a sprint | Partly (see sprint lifecycle) |
| Board | Columns by status, drag between columns, swimlanes, quick filters | Yes |
| Item fields | Summary, description, type, status, priority, assignee, reporter, dates, story points, estimate, logged time, labels, release | Yes |
| Releases | Versions with dates and status; items carry a release ("fix version") | Yes |
| Collaboration | Comments with @mentions, attachments, activity feed, notifications | Yes |
| Planning poker, burndown, velocity | Present | Yes |

## Must fix (core conventions)

### 1. Work item keys are by type, not by project
Keys are built as `TYPE-number`, e.g. `TASK-0004`, `FEAT-0002`, `EPIC-0001`
(`WorkItemService.CreateAsync`). In every standard tool the key is **project key + number**, e.g.
`PMS-142`.
- The same key exists in every project: two projects can both have `TASK-0004`. Keys can't be quoted
  in chat, commits or emails without ambiguity, and search by key is unreliable.
- User stories get the `TASK` prefix (`TASK-0003` is a story), so the prefix misleads.
- Changing an item's type would leave it with a wrong prefix.

**Fix (backend + frontend):** add a short, unique **project key** (2–10 capital letters, set on
project creation, e.g. `PMS`, `HRM`), and generate `KEY-n` per project with no zero padding. Show the
project key in project lists, headers and pickers.

### 2. "Assigned" is a status
The default workflow is New → **Assigned** → In progress → … Assignment is a field in every standard
tool; making it a status means reassigning or unassigning puts the status out of sync, and boards get
a column that duplicates the assignee field.

**Fix (backend workflow seed + frontend):** drop `Assigned` from the default workflow. Typical default:
To do → In progress → In review → Testing → Done, with Re-opened as a transition back, not a resting
status (optional).

### 3. No status categories, and two "done" statuses
Standard tools put every status into a category (**To do / In progress / Done**). Boards, progress,
burndown, "open items" and reports read the category, so custom statuses still work everywhere. Here
there are no categories, and both `Completed` and `Closed` mean done; the frontend hard-codes
`DONE_STATUSES = {Completed, Closed}`.

**Fix (backend + frontend):** add a category to each workflow status; compute done/open/progress from
the category, not from status names. Keep one terminal status in the default workflow (`Done`),
plus an optional **resolution** field (Done, Won't do, Duplicate, Cannot reproduce) for closed items.

### 4. Roles are global, not per project
A user has one role across the whole system (`User.Role`). In Jira and Azure DevOps a person can be
the lead on one project, a member on another, and have no access to a third. There is also no
**project membership** at all: every signed-in user sees every project.

**Fix (backend first):** add project members with a project role (Admin, Lead, Member, Viewer/Client).
Keep the global role only for system administration. Filter projects and permissions by membership.
The frontend capability checks already go through one helper, so switching them to project roles is
contained.

### 5. Sprints never start or finish
Sprints stay `Planned` forever; the API has no start or complete action, so the frontend infers
"active" from dates. Standard tools have an explicit lifecycle: **Start sprint** (locks scope
baseline, starts burndown) and **Complete sprint** (moves unfinished items to the backlog or next
sprint, records velocity). Without it, velocity and sprint reports can't be trusted.

**Fix (backend + frontend):** `POST /sprints/{id}/start` and `/complete` (with "move open items to"),
one active sprint per board by default, record committed vs completed points at start/complete.

## Should fix (expected by regular users)

| # | Gap | Standard behaviour | Where |
|---|---|---|---|
| 6 | Only scheduling links (Finish-to-start etc.) | Also **blocks / is blocked by, relates to, duplicates, clones**; scheduling links are a Gantt add-on | Backend + UI |
| 7 | History records comments and attachments only | Every field change logged (who, when, from → to) on the item's History tab | Backend |
| 8 | One global workflow for all work items | Workflow per project and per type (e.g. bugs have a Verified step) | Backend + admin UI |
| 9 | Capacity in hours, estimates in points | Plan capacity in the same unit the team estimates in (points or hours), chosen per project | Backend + UI |
| 10 | Time tracking: estimate + one "actual" number | Work log entries (who, when, how long, note) and remaining estimate | Backend + UI |
| 11 | No watchers | Reporter, assignee and anyone who opts in get notified on changes | Backend + UI |
| 12 | Description is plain text | Rich text or Markdown (headings, lists, code, links, images, @mentions) | Frontend + storage |
| 13 | No saved filters / query | Saved, shareable filters (JQL / WIQL style) used by boards, lists and dashboards | Backend + UI |
| 14 | Board has no WIP limits | Optional per-column WIP limits with a warning when exceeded | Frontend (store in board settings) |
| 15 | No components / areas | Components or area paths to split a project by module or team, with default assignees | Backend + UI |

## Naming and structure (decide, then be consistent)

- **"Issues" means something different here.** In Jira, "issue" is any work item. Here it is a separate
  RAID-log entry (problems affecting delivery), next to Risks and Change requests. That's a valid PMO
  convention, but name the screen **Issue log** or put Risks, Issues and Change requests under one
  **RAID log** heading, so nobody confuses it with bugs.
- **Bugs vs issues:** decide where defects go. Standard answer: defects are **Bug** work items on the
  board; the Issue log is for delivery problems (resourcing, client dependencies, environment outages).
- **Board and backlog per project only:** standard tools allow several boards per project (per team or
  per filter). Fine for now; plan for it when teams share a project.
- **Global views:** "For you" and global Approvals/Documents match standard "Your work" pages. A global
  **all work** search across projects (filter by assignee, status, project) is missing.

## Suggested order

1. Project key and `KEY-n` work item keys (1). Cheap now, painful once real data exists.
2. Status categories, one done status, resolution, drop "Assigned" (2, 3).
3. Sprint start/complete (5).
4. Project membership and project roles (4).
5. Issue links, field history, watchers (6, 7, 11).
6. The rest by user feedback.

Items 1–5 need backend changes first; the frontend changes for each are small once the API supports
them. Until then the frontend can't fix them on its own without faking data, which the project skills
rule out.
