---
name: nextjs-conventions
description: Next.js 16.5 App Router conventions for the Aapmor PMT frontend — routing layout, server vs client components, Cache Components ("use cache"), Server Functions, proxy.ts auth gating. Use before creating or changing any page, layout, route handler, server action, or data-loading code in this repo.
---

# Next.js conventions (Aapmor PMT)

This repo runs **Next.js 16.5.1 / React 19.3 / Tailwind 4** with `cacheComponents: true` and
`partialPrefetching: true` (see `next.config.ts`). APIs differ from older Next.js versions.

## Rule zero: read the bundled docs
Before using any Next.js API you are not 100% sure about, read the matching file in
`node_modules/next/dist/docs/app/` (index: `node_modules/next/dist/docs/llms.txt`). Most-used:

| Topic | File |
|---|---|
| Caching / `use cache` / `cacheLife` / `cacheTag` | `getting-started/caching.md` |
| Server vs client components | `getting-started/server-and-client-components.md` |
| Server Functions, `refresh()`, `updateTag` | `getting-started/mutating-data.md` |
| Auth + session with Cache Components | `guides/authentication-with-cache-components.md`, `guides/authentication.md` |
| Request gating (replaces middleware) | `getting-started/proxy.md` |
| Data access layer / security | `guides/data-security.md`, `guides/backend-for-frontend.md` |
| Forms | `guides/forms.md` |
| Instant navigation validation | `guides/instant-navigation.md` |

Heed deprecation notices from `next dev` / `next build`.

## Route structure
All routes live under `src/app`. Use route groups to separate shells:

```
src/app/
  (auth)/login/page.tsx                 # unauthenticated shell
  (app)/layout.tsx                      # sidebar + topbar shell, session behind <Suspense>
  (app)/dashboard/page.tsx              # role-based home (exec / PM / team)
  (app)/projects/page.tsx
  (app)/my-work/page.tsx                # team dashboard + assigned tasks
  (app)/projects/[projectId]/
      layout.tsx                        # project header + tabs
      page.tsx                          # project dashboard (PRJ-03)
      backlog/  board/  sprints/[sprintId]/  releases/  milestones/  risks/  issues/
      change-requests/  documents/  team/  activity/  settings/
  (app)/work/[workItemId]/page.tsx      # work item detail (also used as intercepted modal)
  (app)/resources/  (app)/reports/  (app)/approvals/  (app)/search/
  (app)/admin/users/  admin/permissions/  admin/workflows/  admin/integrations/
src/app/api/...                         # Route Handlers proxying client-side calls to the PMS API
```

- URL ids are the backend **GUIDs** (projects have no short key). Show `taskCode` / `riskCode` /
  `issueCode` in the UI, never the GUID.
- Every route segment that fetches gets a `loading.tsx` or explicit `<Suspense>` and an `error.tsx`.
- Dynamic params are async: `const { projectId } = await params`.
- Use typed `PageProps<'/projects/[projectId]'>` / `LayoutProps<...>` helpers (already used in `layout.tsx`).

## Server vs client
- Default to **Server Components**. Add `"use client"` only for interactivity (drag & drop, forms,
  charts, popovers, local state). Push the boundary as deep as possible — a page stays server,
  a `<BoardClient>` child is client.
- Never import server-only modules (`src/server/**`, DB/API secrets) into client files. Mark them
  with `import "server-only"`.
- Pass serialisable props only across the boundary (no class instances, functions except Server Functions).

## Data and caching
- The backend is the separate ASP.NET Core ProjectManagementPlatform API (`../project-management-platform-api`). All calls go through the
  server-only data access layer in `src/server/dal/*` with the user's JWT from an httpOnly cookie
  (see `pmt-data-layer`). Browser code never calls the API directly.
- Session reads (`cookies()`) are request-time → keep them behind `<Suspense>`; use
  `"use cache: private"` for session-derived UI. Most PMS data depends on the user's token, so
  default to uncached reads and add `"use cache"` deliberately.
- Tag cached reads by entity (`cacheTag('project:<id>')`, `cacheTag('workitem:<id>')`) and call
  `updateTag(...)` from the Server Function that mutates them.
- Use `refresh()` only to refresh router state; it does not revalidate tagged data.

## Auth gating
- `src/proxy.ts` does a cheap optimistic check (session cookie present → else redirect `/login`).
- The PMS API validates the JWT on every call; role checks in the UI are presentation only
  (see `pmt-rbac`). Never treat proxy or hidden buttons as security.

## Hygiene
- Path alias `@/*` → `src/*`.
- `npm run lint` and `npx tsc --noEmit` must pass before calling work done.
- Metadata: set `title` via `metadata` / `generateMetadata` using the template `"%s · Aapmor PMT"`.
