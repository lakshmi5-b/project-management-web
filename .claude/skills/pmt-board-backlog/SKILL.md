---
name: pmt-board-backlog
description: Building the interactive work views of the PMT — Kanban/sprint board, backlog with drag-and-drop ranking, sprint planning and capacity, work item hierarchy tree, work item detail panel, dependency links, and planning poker. Use when implementing drag and drop, boards, backlog, sprint planning, or the work item detail UI.
---

# Board, backlog and work item views (SPR, TSK, WBS, DEP)

## Libraries
- Drag and drop: **@dnd-kit/core + @dnd-kit/sortable** (keyboard sensor included). Do not use
  react-beautiful-dnd (unmaintained).
- Long lists (backlogs > 200 items): `@tanstack/react-virtual`.
- Rich text (description, comments with @mentions): **Tiptap** with the mention extension.

## Board (sprint / project)
- Columns: the `WorkItemStatus` list by default; if `/api/workflows` defines one for the project,
  use its statuses (TSK-07).
- Dropping a card calls a Server Function that does `PUT /api/workitems/{id}` with the full current
  item plus the new `status` (numeric). The backend does not enforce transitions, so the UI applies
  the default flow and snaps back with a reason when a move isn't allowed (e.g. closing a
  UserStory as a non-TeamLead, TSK-08).
- Column headers: status name, count, optional WIP limit.
- Swimlanes: none / assignee / epic / priority.
- Card shows: type icon, `taskCode`, title (2 lines), priority icon, story points, assignee avatar
  (`assigneeName`), tags (split the comma string; max 2 + "+n"), blocked indicator if a
  FinishToStart dependency is unfinished.
- Quick filters: Only my issues, Recently updated, type, assignee, label. Filters live in the URL query string.
- Stakeholder role: read-only board, drag disabled.

## Backlog (SPR-06)
- Sections: active sprint(s), planned sprints, backlog. Drag items within and between sections.
- Reorder: `POST /api/backlog/reorder { projectId, orderedWorkItemIds }` — send the **whole**
  ordered list of ids after the drop (optimistic, roll back on failure).
- Move between sprint and backlog: `POST /api/backlog/assign-sprint { workItemId, sprintId | null }`.
- Inline create row at bottom of each section; inline edit of story points.
- Multi-select (shift/ctrl click) and bulk move to sprint (one assign-sprint call per item).
- Sprint header: name, dates, goal, estimated hours vs `capacityHours` (SPR-03, capacity is in
  hours); warn when over capacity.
- Start / complete sprint: the API has no endpoint yet — show the buttons disabled with
  "Coming soon" until the backend adds them; don't fake it client-side.

## Keyboard accessibility for DnD
- dnd-kit `KeyboardSensor` with `sortableKeyboardCoordinates`.
- Plus a non-drag path: card "…" menu → "Move to" (status / sprint / top / bottom).
- Live region announcements: "Moved PMT-12 to In Review".

## Work item detail
- Route `/work/[workItemId]`; when opened from a board/backlog use an intercepted route to show it
  as a side panel/modal while keeping the board visible. Check docs for parallel/intercepting routes.
- Layout: left = title, description, child items, dependencies, attachments, tabs (Comments, History);
  right = status, assignee, priority, sprint, release, dates, story points, estimated vs actual
  hours, tags, parent breadcrumb.
- Every field edits inline with optimistic update (each save is a full `PUT`).
- Breadcrumb shows hierarchy: Project › Epic › Feature › UserStory › Task (walk `parentId`).
- Effort (TSK-04): the API stores only `actualHours`. "Log time" adds hours to `actualHours`;
  there is no per-entry log yet (BRD Q6).
- Attachments: `GET /api/documents/workitem/{id}`, upload multipart with `workItemId` and category `Attachment`.
- Comments: `/api/collaboration/workitems/{id}/comments`; History: `/api/search/audit?entityType=WorkItem&entityId=`.

## Hierarchy tree (WBS)
- Load `GET /api/workitems/project/{projectId}` once and build the tree from `parentId`.
  Expandable tree table; columns: taskCode, title, type, status, assignee, points, progress.
- Create child only offers valid child types (table in `pmt-domain-model`) — the API doesn't validate.

## Dependencies (DEP-01..03)
- Link dialog: type (FinishToStart, StartToStart, FinishToFinish, StartToFinish) + target search;
  `POST /api/dependencies { sourceWorkItemId, targetWorkItemId, dependencyType }`.
- Show "blocks / blocked by" lists on the item; a timeline (Gantt-style) view with arrows for the project.
- Behaviour for blocked/overdue dependencies is an open question (Q22) — display only, no auto-rescheduling.

## Planning poker (SPR-05)
- Start: `POST /api/backlog/planning-poker` for a work item; vote: `.../{sessionId}/vote` (integer
  points); reveal: `.../{sessionId}/reveal` sets `finalPoints`. Status: Open → Revealed → Closed.
- Deck: 0, 1, 2, 3, 5, 8, 13, 21 (numbers only — the API stores integers). Votes hidden until reveal.
- No realtime channel in the backend — isolate behind `usePokerSession()` and poll with TanStack Query.
