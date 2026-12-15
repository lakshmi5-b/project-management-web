# Aapmor PMT — web

Frontend for the Aapmor Project Management Tool, a Jira-style app for projects, backlogs, boards,
sprints, releases, risks, issues, change requests, approvals, documents and resources.

Next.js 16.5 (App Router, Cache Components), React 19, Tailwind 4, TanStack Query, TypeScript strict.
It talks to the ASP.NET Core API in `../project-management-platform-api`.

## Run it

```bash
cp .env.example .env.local   # points at the hosted API on Azure
npm install
npm run dev
```

Open http://localhost:3000 and sign in with a seeded account: `admin` / `Admin@123`,
`pm` / `Pm@12345` or `member` / `Member@123`.

The hosted API sleeps when idle, so the first request of the day can take about a minute. The login
page wakes it as soon as it opens (`/api/warmup`) and says so if it's slow.

To use a local API instead, run `dotnet run --project src/ProjectManagementPlatform.API` in the API
repo and set `PMS_API_URL=http://localhost:5053` in `.env.local`. Restart `npm run dev` after
changing `.env.local`.

If you serve the production build (`next start`) on anything other than localhost, use HTTPS:
the session cookies are marked Secure in production, and browsers drop them over plain HTTP.

## How it fits together

- The browser never sees the JWT. `src/features/auth/actions.ts` signs in and stores the token in an
  httpOnly cookie. Every API call goes to the same-origin proxy `/api/pms/*`
  (`src/app/api/pms/[...path]/route.ts`), which adds the bearer token and forwards to `PMS_API_URL`.
- `src/proxy.ts` sends signed-out visitors to `/login`.
- Server state lives in TanStack Query. Each feature has an `api.ts` with its queries and mutations.
- Enum values go to the API as numbers and come back as names. `src/lib/api/enums.ts` handles both.

More detail in `docs/architecture.md`, `docs/api-integration.md` and `docs/progress.md`.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Dev server on port 3000 |
| `npm run build` | Production build |
| `npm run typecheck` | Generate route types and run `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm test` | Unit and component tests (Vitest) |

On Windows, run `npm test` from a path with an upper-case drive letter (`C:\...`). If the shell is
in `c:\...` (VS Code's terminal sometimes does this), Vitest loads twice and every suite fails with
`Cannot read properties of undefined (reading 'config')`.
