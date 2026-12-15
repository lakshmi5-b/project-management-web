---
name: pmt-data-layer
description: How the PMT frontend talks to the PMS backend (ASP.NET Core API, JWT) — login and httpOnly token cookie, server-only API client and data access layer, enum name↔number mapping, Server Functions for mutations, cache tags, TanStack Query for interactive data, multipart uploads, error handling, and forms with react-hook-form + zod. Use when fetching data, adding a mutation, building a form, or wiring any screen to the API.
---

# Data layer and forms

Backend: `project-management-platform-api` (ASP.NET Core, local checkout `../project-management-platform-api`).
Endpoint list: [api-endpoints.md](api-endpoints.md). DTO shapes: `pmt-domain-model` reference.

## Running the backend locally
```
cd ../project-management-platform-api
dotnet run --project src/ProjectManagementPlatform.API          # http://localhost:5053, Swagger at /swagger
```
SQLite by default; if the schema changed, delete `src/ProjectManagementPlatform.API/pms.db` once.
Seed logins: `admin` / `pm` / `member` (passwords in `../project-management-platform-api/README.md`; put them only in
`.env.local` / test fixtures, never in code or chat).

Frontend env (`.env.local`, server-only):
```
PMS_API_URL=http://localhost:5053
```

## Architecture: backend-for-frontend
The browser never calls the .NET API. Next.js server code does, with the user's JWT:
- No CORS setup needed on the API.
- The JWT never reaches client JavaScript.

```
src/server/session.ts        # read/write the auth cookie, requireSession()
src/server/api-client.ts     # "server-only" fetch wrapper: base URL, Bearer token, enum mapping, typed errors
src/server/dal/<module>.ts   # one function per endpoint, returns typed DTOs
src/server/actions/<module>.ts  # "use server" mutations: zod → DAL → updateTag
src/lib/schemas/<module>.ts  # zod schemas shared by forms and actions
src/lib/query/               # TanStack Query client + keys (client-side interactive data)
src/mocks/                   # MSW handlers/fixtures matching backend DTOs (tests, offline dev)
```

## Auth flow
1. Login form → Server Function `login()` → `POST /api/auth/login { userName, password }`.
2. On 200: set an **httpOnly, secure, sameSite=lax** cookie `pmt_session` holding the token, with
   `expires = expiresAt`. Store `userId, fullName, role` in a second non-sensitive cookie or in the
   same sealed session (iron-session style — see `nextjs-conventions` auth docs).
   (The backend guide suggests localStorage; we don't, because httpOnly cookies keep the token out of JS.)
3. `api-client` reads the cookie and sends `Authorization: Bearer <token>`.
4. Any 401 from the API → clear the cookie → redirect to `/login?next=<path>`.
5. Logout = delete the cookie (no backend logout endpoint).
6. `src/proxy.ts` only checks the cookie exists for `(app)` routes; it does not verify the JWT.

## Enum mapping — important
The API has **no `JsonStringEnumConverter`**:
- **Responses** mostly return enum fields as **names** (`"InProgress"`), because DTOs use strings.
- **JSON request bodies** must send **numbers** (`status: 3`). Sending `"InProgress"` fails binding (400).
- **Query-string** enum params (`?status=Resolved`) accept names.

Do the conversion in one place: the DAL/action takes names, `api-client` helpers convert with
`toEnumValue()` from `src/types/domain/enums.ts`. Components never see numbers. If the backend
adds a string enum converter later, only this layer changes.

## Reads
- Server Components call DAL functions. Data that depends on the user's token is request-time:
  render it behind `<Suspense>`. Use `"use cache"` only for data you key by something passed in
  (e.g. `projectId`) and that is the same for every role — most PMS data is not, so default to
  uncached and add caching deliberately.
- Tag convention when caching: `project:{id}`, `project:{id}:workitems`, `workitem:{id}`,
  `sprint:{id}`, `notifications:{userId}`.
- Client-side interactive data (board, backlog, notifications polling, search-as-you-type, poker):
  TanStack Query calling **Route Handlers** under `src/app/api/*` that proxy to the DAL
  (so the token stays server-side). Keys in `src/lib/query/keys.ts`; seed with server data.
- Filtering: list endpoints mostly return everything for a project; filter/sort/paginate in the UI
  for now and note when a list will need server paging.

## Writes
```ts
"use server";
export async function updateWorkItemStatus(id: string, status: WorkItemStatusName): Promise<ActionResult<WorkItemDto>> {
  const current = await dal.workItems.get(id);                 // PUT is a full replace
  const updated = await dal.workItems.update(id, { ...toUpdateRequest(current), status });
  updateTag(`workitem:${id}`); updateTag(`project:${current.projectId}:workitems`);
  return { ok: true, data: updated };
}
```
- `ActionResult<T> = { ok: true; data: T } | { ok: false; error?: string; fieldErrors?: Record<string, string[]> }`.
  Map API 400 (ASP.NET `ValidationProblemDetails` `errors`) to `fieldErrors`, `{ message }` bodies
  (401/409) to `error`. Don't throw for expected business errors.
- Optimistic UI (drag and drop, status, reorder, comments): `useOptimistic` or TanStack `onMutate`,
  roll back + toast on failure.
- Uploads: `POST /api/documents/upload` multipart (`projectId`, optional `workItemId`, `category`,
  `file`). Build `FormData` in a Server Function / Route Handler; don't set `Content-Type` manually.
  Downloads stream through a Route Handler that adds the Bearer token.

## Forms
- `react-hook-form` + `@hookform/resolvers/zod`; the same zod schema validates in the Server Function.
- Schemas mirror the backend request DTOs (required fields, types). Example `createProjectSchema`:
  `name, clientName, projectManagerId (uuid), startDate, endDate (≥ startDate), projectType, priority, budget ≥ 0`.
- shadcn `Form` components; inline field errors, form-level error at top, submit disabled while pending.
- Dates: send `YYYY-MM-DD` (or ISO); display with `date-fns`.

## Errors and loading
- `error.tsx` per route segment; Query errors inline with retry.
- 401 → login; 403 → "You don't have access"; 404 → `notFound()`; 409 → show the message.
- If the API is down in dev, show a clear "Backend not reachable at PMS_API_URL" error.
- Page-level loading = skeletons matching the layout.
