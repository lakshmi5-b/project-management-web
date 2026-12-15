@AGENTS.md

# Aapmor PMT — frontend

Internal Jira-style project management tool for Aapmor. Next.js 16.5 (App Router, Cache Components),
React 19, Tailwind 4, TypeScript strict. Requirements: BRD v1.0 (7 Dec 2026).

Backend: separate ASP.NET Core PMS API (JWT), repo `project-management-platform-api`, usually
checked out at `../project-management-platform-api`. Run it with `dotnet run --project src/ProjectManagementPlatform.API` (http://localhost:5053,
Swagger at /swagger). Its enums and DTOs in `../project-management-platform-api/src/ProjectManagementPlatform.Core` are the source of truth for
data shapes. The frontend calls it only from server code (backend-for-frontend), with `PMS_API_URL`.

Reference docs:
- `docs/reference/pms-api-ui-guide.md` — backend team's BRD coverage, API catalog and UI guide (v1.0,
  10 Dec 2026), with notes on what is out of date. Newest copy: `../project-management-platform-api/docs/PMS_Coverage_API_UI_Guide.md`.
- `docs/ui-enhancements.md` — UI review and enterprise enhancement plan (11 Dec 2026).

Project skills in `.claude/skills/` — use them:
- `nextjs-conventions` — routing, server/client, caching, Server Functions (read bundled Next docs first)
- `aapmor-design-system` — brand colors, tokens, shadcn/ui, status colors, a11y
- `frontend-design` — design-lead process: token plan, avoiding generic AI-design defaults, type, motion, copy
- `pmt-domain-model` — backend DTOs and enums, BRD requirement IDs, hierarchy, workflows
- `pmt-rbac` — roles from the JWT, role × resource permissions
- `pmt-data-layer` — auth cookie, API client, enum mapping, mutations, TanStack Query, forms; API endpoint list
- `pmt-board-backlog` — board, backlog drag & drop, work item detail, dependencies, planning poker
- `pmt-dashboards-charts` — dashboards, KPI tiles, sprint charts
- `pmt-new-module` — recipe for adding a module
- `pmt-testing` — Vitest, RTL, MSW, Playwright

Planned libraries (install when first used): shadcn/ui, lucide-react, sonner, @tanstack/react-query,
@tanstack/react-table, @tanstack/react-virtual, react-hook-form, zod, @hookform/resolvers, date-fns,
@dnd-kit/core, @dnd-kit/sortable, recharts, @tiptap/react, msw, vitest, @playwright/test.
