# UI review and enterprise enhancements

Reviewed 11 Dec 2026 against the `aapmor-design-system` and `frontend-design` skills, on commit
`b362771` (base UI), running locally against the PMS API at 1440 × 900.

## Where it stands

The base UI is functionally broad: about 30 screens covering every BRD module, role-aware navigation,
Ctrl+K search, drag and drop on board and backlog, honest "API limit" notes, skeleton loading states,
visible focus rings and reduced-motion support. The foundation (Radix, TanStack Query, react-hook-form,
zod, dnd-kit, Recharts, a BFF proxy) is the right one for an enterprise app.

What holds it back from feeling enterprise-grade is mostly **identity, density tooling and polish**, not
missing screens. Right now it looks like a careful generic SaaS template: Geist (the Next.js default),
slate greys, identical rounded panels, all-caps status pills and column headers, monospace task codes and
middle-dot meta strings. Nothing on screen says Aapmor except the logo.

## Bugs and quick fixes (do first)

| # | Issue | Where | Fix |
|---|---|---|---|
| B1 | Browser tab title reads "Aapmo r PMT" on every page that has no own title | `src/app/layout.tsx` line 9 | Fix the typo in `title.default` |
| B2 | Next.js dev error badge: `Date.now()` read while prerendering | `getSessionUser` in `src/server/session.ts` | Read the request first (`await connection()`), or move the expiry check out of the prerender path |
| B3 | Sidebar shows the word "Loading…" as the project name | `sidebar.tsx:209` | Use a skeleton bar the size of the name |
| B4 | Every page waits for the project to load before requesting its own data (two-step waterfall) | project-scoped pages | Fetch project and page data in parallel; prefetch project on hover in lists |
| B5 | Only 2 live regions in the app | drag and drop, toasts, inline saves | Announce moves and saves ("Moved TASK-0004 to In review") |

## Design direction (proposal)

**Subject:** an internal delivery tracker for an IT services company. **Audience:** Aapmor delivery staff
who live in it all day, plus clients who glance at it weekly. **Primary job:** show what is moving, what is
stuck and who owns it, faster than asking someone.

### Plan, first pass
- Color: navy ink, Aapmor blue accent, white canvas, slate lines.
- Type: Inter.
- Layout: card grid dashboards, Jira-style everything else.

### Review against the defaults, and what changed
- *Inter + card grid + blue accent* is what any PM tool brief produces, and it's the SaaS-card kit
  (trait 4). Changed: the distinctive element comes from Aapmor's own mark instead.
- The logo's one expressive shape is the **orbit swoosh around the O** (periwinkle → Aapmor blue).
  That becomes the single bold motif: progress is drawn as an orbit arc, not a bar. Used only where
  something is genuinely "in flight" (project progress, sprint progress, release readiness). Everywhere
  else stays quiet.
- Monospace task codes and all-caps pills (trait 5) dropped: codes use the UI face with tabular figures;
  statuses are sentence case.

### Revised plan
**Color** (cool, not cream; navy is the real logo navy, not a tinted near-black stand-in)

| Name | Hex | Role |
|---|---|---|
| Ink | `#091325` | Text, sidebar, primary buttons |
| Orbit blue | `#0600FF` | Selection, links, focus, the orbit arc's head. Never large fills |
| Periwinkle | `#7897FF` | Orbit arc tail, chart series 2, hover fills (never text: fails contrast) |
| Canvas | `#F4F6FB` | App background behind working surfaces |
| Line | `#DCE2EE` | Borders and dividers, one weight |
| Surface | `#FFFFFF` | Boards, tables, panels |

Status/priority hues stay as defined in `aapmor-design-system`.

**Type**
- One family: **Hanken Grotesk** (variable; slightly narrow, crisp at 13–14px, real tabular figures).
  Replaces Geist and Geist Mono.
- Scale (1.2 ratio from 14px base): 12 / 14 / 17 / 20 / 24 / 29. Page titles 24/600, section titles
  17/600, body 14/400, metadata 12/500. Task codes 13/500 with `font-variant-numeric: tabular-nums`.
- Sentence case everywhere: column headers, statuses, sidebar groups.

**Layout**
Working screens are left-aligned, full-bleed and dense; summary screens get one orbit "hero" and then
plain rows, not a grid of identical cards.

```
Project summary (today)               Project summary (proposed)
+------+------+------+------+         +--------------------------------------------+
| card | card | card | card |         |  (orbit 96%)  Internal PMS Platform        |
+------+------+------+------+         |   ring        Healthy · 181 days ahead     |
| card | card | card | card |         |               4 open · 0 risks · 0 issues  |
+------+------+------+------+         +--------------------------------------------+
| card       | card       |           Needs attention   (only rows with problems)
+------------+------------+           ------------------------------------------
| card                    |           Status   ███████████▒▒▒▒▒░░░░░  New 2 · ...
+-------------------------+           ------------------------------------------
                                      Milestones                 Recent activity
```

**Principles**
1. One orbit, used only for in-flight progress. If two orbits appear on one screen, remove one.
2. Borders mean grouping, shadows mean floating (menus, dialogs). No shadows on resting surfaces.
3. Radius follows hierarchy: 4px controls, 6px rows/cards, 10px dialogs.
4. Motion only answers actions: a card settling into its new column, a row sliding into a sprint.
   One page-load moment: the orbit arc drawing on the project summary.
5. Copy names things the way delivery staff say them: "Move to In review", "Plan sprint", "Assign to me".

## Enterprise capabilities to add

### P1: daily efficiency (biggest impact for heavy users)
1. **Real data tables** (TanStack Table, installed): sticky header, column chooser, resize and reorder,
   density toggle (compact / comfortable), multi-select with bulk actions (assign, move to sprint,
   change status), CSV export, virtualised rows. Use for All work, Issues, Risks, CRs, Documents,
   Resources, Users, Audit.
2. **Saved views and filters**: name and share a filter set (URL already holds filters). Pin views in
   the sidebar per project. This is the main reason teams stay in Jira.
3. **Comboboxes instead of native selects**: 46 native `<Select>`s today. Assignee, sprint, release and
   parent pickers need search, avatars and keyboard selection (`cmdk` is already installed).
4. **Date picker and date ranges** with working-day awareness for due dates and sprint dates.
5. **Command palette actions**, not just search: "Create bug", "Go to board", "Assign to me", "Move to
   In review" on the selected item. Add a `?` shortcut sheet (C = create, / = search, J/K = next/prev).
6. **Undo on destructive and bulk actions** via the toast ("3 items moved to Sprint 4 · Undo").

### P2: trust, scale and governance
7. **Timeline view**: Gantt of epics/features with the four dependency types drawn as links (DEP-03).
8. **Permission-aware UI everywhere**: disabled controls explain why, read-only mode for Stakeholders
   is visibly read-only, not just missing buttons.
9. **Field-level history** in the item detail, once the API logs field changes.
10. **Notification preferences** and a grouped notification center (by project, by type).
11. **Dark mode** through semantic tokens (0 `dark:` styles today). Do the token layer now even if dark
    mode ships later; it also makes future rebrands cheap.
12. **Responsive read-only views** for client stakeholders on phones: summary, releases, approvals.

### P3: engineering quality that users feel
13. **Measure production speed**: `next build && next start`, track page load and interaction timing;
    dev mode compiles each page on first visit (5–10s), which is not representative.
14. **Error monitoring and tracing** (OpenTelemetry → Azure Monitor or Sentry).
15. **Component workbench and visual regression** (Storybook or Ladle + Playwright screenshots) so the
    design system stays consistent as screens grow.
16. **Accessibility in CI**: axe checks in Playwright on every main screen.
17. **Locale-aware dates, numbers and currency** (budget is shown as `0 of 5,00,000`, which is Indian
    grouping; make it a deliberate user/org setting).

## Generic patterns to remove

| Pattern | Count | Replace with |
|---|---|---|
| Monospace for task codes and small data | 18 uses | UI face, tabular figures |
| Middle-dot meta strings (`A · B · C`) | 26 uses | Labelled fields or separate columns |
| `uppercase` labels and pills | 8 uses | Sentence case, weight for emphasis |
| Same radius on every surface | 72 uses of md/lg/xl | Radius by hierarchy (principle 3) |
| Identical panel cards on summary/dashboards | — | One orbit hero, then rows |

## Suggested order

1. Bugs B1–B5 (half a day).
2. Token layer + typeface + sentence case + radius rules (1–2 days, touches globals and `components/ui`).
3. Data table, comboboxes, date picker as shared components (3–4 days).
4. Saved views, command actions, undo (3 days).
5. Project summary redesign with the orbit hero (1–2 days), then dashboards.
6. P2 items by BRD priority.
