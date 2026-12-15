# Frontend architecture (proposed)

Status: **proposal, awaiting approval.** Keeps the existing stack (Next.js 16.5, React 19, Tailwind 4, TS strict).
Adds only libraries already listed in `CLAUDE.md`.

## 1. System overview

```text
 Browser (React client components, TanStack Query)
    │  same-origin fetch  /api/pms/**        (cookie: pmt_session, httpOnly, SameSite=Lax)
    ▼
 Next.js server
    ├─ src/proxy.ts            optimistic gate: no session cookie → /login?next=…
    ├─ (app)/layout.tsx        reads session server-side → user + role into context
    ├─ app/api/pms/[...path]   BFF proxy: Origin check on writes, adds Authorization: Bearer <jwt>,
    │                          streams body (JSON, multipart, file download), maps 401 → clears cookie
    └─ server actions          login / logout only (set / clear cookie)
    │
    │  HTTPS, Bearer JWT        PMT_API_URL (server-only env)
    ▼
 ASP.NET Core API (.NET 10)  ──►  EF Core  ──►  SQLite (dev) / SQL Server
    ├─ JWT validation, role claim
    ├─ Local disk / Azure Blob   (documents)
    └─ SMTP / Teams webhook      (notifications, if enabled)
```

### Why a BFF proxy instead of calling the API from the browser
| Option | Pros | Cons |
|---|---|---|
| **A. BFF proxy (recommended)** | JWT never reachable from JS (XSS can't steal it). No CORS change to the backend. One place for 401 handling and Origin/CSRF checks. Same-origin downloads work with the cookie. | One extra hop (~ms on the same host). |
| B. Browser → API with CORS | Simplest network path | Token in JS memory or localStorage (XSS risk), needs a backend CORS change, download links need the token in the URL. |
| C. Everything via Server Components + Server Functions | Fewest client bundles | Board, backlog drag, detail panel and polling are highly interactive. Every interaction becomes a server round-trip plus re-render. Optimistic DnD is clumsier. |

The proxy forwards paths **only** to `PMT_API_URL/api/*` and rejects anything else, so it can't be used to reach other hosts.

## 2. Authentication flow
1. `/login` form → server action → `POST /api/auth/login`.
2. On success: set `pmt_session` (JWT, httpOnly, Secure in prod, SameSite=Lax, `maxAge` = token expiry).
   The JWT's claims (id, name, role) are decoded **server-side** to render the shell. No extra call is needed.
3. `proxy.ts` redirects to `/login?next=<path>` when the cookie is missing or expired.
4. Any 401 from the API → the BFF clears the cookie → the client redirects to `/login?next=<current path>` and shows "Your session expired".
5. Logout → server action clears the cookie.

No refresh token exists in the backend. Users re-login after 8h. A gentle 10-minute warning before expiry is in scope.

## 3. Authorization in the UI
- `src/lib/auth/capabilities.ts` maps **role → capabilities** (e.g. `project.create`, `workitem.close`,
  `admin.users`), seeded from BRD §5 and the backend's own role attributes.
- `useCan(cap)` / `<Can cap>` hide actions a role never has, and disable with a reason when a rule blocks it right now
  ("Only a Team Lead can close this item").
- **This is presentation only.** Until backend change A10 lands, the API accepts these actions from any role.
  This is documented in discovery S2.

## 4. Data layer
- `src/lib/api/client.ts`: `apiFetch<T>(path, init)` → `/api/pms/<path>`. Parses `{ message }` errors into
  `ApiError { status, message }`. Handles 401 globally.
- `src/lib/api/enums.ts`: one table per enum: string ↔ number ↔ label (`TimeAndMaterial ↔ 2 ↔ "T&M"`).
  Responses are kept as string unions. Requests are converted at the service boundary.
- `src/features/<module>/api.ts`: typed functions per endpoint. `hooks.ts`: TanStack Query hooks with keys from
  `src/lib/query-keys.ts`.
- Validation: zod schemas for forms and for parsing the few responses the UI depends on structurally.
  Not every DTO, which would add cost with little value.
- Caching: `staleTime` 30s default; users and workflows 5 min (they rarely change).
  Mutations invalidate the narrowest keys (`['workItems', projectId]`, `['workItem', id]`).
- Optimistic updates with rollback for: board drag, backlog reorder, assign to sprint, inline field edits, mark-read.
- Notifications poll every 60s and pause while the tab is hidden.
- User names: `useUsers()` loads `/users` once and builds an ID→user map for every `authorId` / `ownerId`.

## 5. Folder structure

```text
src/
├─ app/
│  ├─ (auth)/login/                     page + server action
│  ├─ (app)/layout.tsx                  shell: sidebar, top bar, providers
│  ├─ (app)/page.tsx                    home: role-based dashboard
│  ├─ (app)/projects/                   list
│  ├─ (app)/projects/[projectId]/       layout (header + tabs)
│  │    overview/ backlog/ board/ sprints/ items/ releases/ risks/ issues/
│  │    change-requests/ documents/ approvals/ discussions/ settings/
│  ├─ (app)/items/[itemId]/             full-page work item (detail also opens as side panel)
│  ├─ (app)/resources/  (app)/my-work/  (app)/notifications/
│  ├─ (app)/admin/users|roles|workflows|integrations|audit/
│  └─ api/pms/[...path]/route.ts        BFF proxy
├─ proxy.ts
├─ components/
│  ├─ ui/                               shadcn primitives (button, dialog, popover, command, …)
│  └─ shared/                           StatusBadge, PriorityIcon, TypeIcon, UserAvatar, UserPicker,
│                                       EmptyState, ErrorState, PageHeader, DataTable, ConfirmDialog
├─ features/
│  ├─ auth/  projects/  work-items/  backlog/  board/  sprints/  releases/  risks/  issues/
│  ├─ change-requests/  documents/  approvals/  resources/  collaboration/  notifications/
│  ├─ search/  dashboards/  admin/
│  │    each: api.ts · hooks.ts · types.ts · schemas.ts · components/
├─ lib/
│  ├─ api/ (client, errors, enums)  auth/ (session, capabilities)  query-keys.ts  format.ts  cn.ts
└─ server/                              "server-only": session cookie helpers, api base URL
```

Folders are created as each module is built. No empty scaffolding.

## 6. Design direction: "built by a product team, not generated"

What makes a UI look AI-generated, and what we do instead:

| Avoid | Do instead |
|---|---|
| Gradient hero banners, glassmorphism, glowing cards | Flat white surfaces on a `slate-50` canvas, 1px `slate-200` borders, shadows only on popovers/dialogs |
| Big rounded "bubbly" cards (16–24px radius) | 6px radius on controls, 8px on panels |
| KPI tiles with giant pastel icon circles | Compact stat rows: label, number in tabular figures, small delta or link. Charts only where a trend matters |
| "Welcome back, Priya! 👋" banners, emoji, marketing copy | Plain, specific copy: "3 items due this week" |
| Everything centered, lots of empty padding | Dense, left-aligned, information-first layouts (14px base, 13px in tables, 36–40px rows) like Jira/Linear |
| Rainbow status colors everywhere | Neutral UI; color only on status/priority badges, always with a label or icon |
| Generic stock illustrations in empty states | One line of text + the one action that fixes it |
| Purple-blue gradient buttons | Solid navy primary button; brand blue for focus rings, links and active nav only |

Tokens (from the `aapmor-design-system` skill, kept):
- Brand: navy `#091325` (sidebar, primary button), blue `#0600FF` (focus/active/links, used sparingly),
  periwinkle `#7897FF` (fills, chart series 2, never text).
- Type: Hanken Grotesk, self-hosted WOFF2 in `src/app/fonts` (see `docs/ui-enhancements.md` for the scale); numbers use `tabular-nums`.
- Spacing on a 4px grid. Status, priority, type and risk colors are defined once in `src/lib/ui/semantic.ts`.
- Light theme first. Dark theme is not in the BRD. Tokens are written so it can be added later.

### Shell
- Left sidebar (240px, collapses to 56px): logo tile, Home, My work, Projects (recent list), Resources,
  Notifications, Admin (admins only).
- Top bar (48px): breadcrumb, Ctrl+K search, "Create" button (work item quick-create), bell with unread count, user menu.
- Project pages: compact header (name, client, status, hold flag) + tab bar.
- Work item detail opens as a **right-side panel** over board/backlog (URL `?item=<id>`, so it's shareable),
  or full page at `/items/[id]`.

## 7. Accessibility
WCAG 2.2 AA: Radix-based primitives (focus trap, ARIA), visible focus rings, labels on every input,
keyboard alternative for every drag ("Move to…" menu), live-region announcements on moves,
no color-only meaning, `prefers-reduced-motion` respected.

## 8. Testing
Vitest + React Testing Library for components, hooks and enum/format utils. MSW **only inside tests**.
Playwright for end-to-end flows against a real running API (needs B1 resolved). axe checks in Playwright.
