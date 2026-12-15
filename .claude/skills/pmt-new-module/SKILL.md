---
name: pmt-new-module
description: Step-by-step recipe for adding a new feature module or screen to the PMT frontend (e.g. risks, issues, change requests, releases, documents) — folder layout, types, schema, DAL, Server Functions, routes, components, permissions, mocks, tests. Use when the user asks to build a new module, page, or CRUD screen.
---

# Adding a PMT module

Example: adding **Risks** (RSK-01..03). Replace `risk` with your entity.

## 1. Understand
- Read the backend first: the controller (`../project-management-platform-api/src/ProjectManagementPlatform.API/Controllers/RisksController.cs`),
  its DTOs in `../project-management-platform-api/src/ProjectManagementPlatform.Core/DTOs/`, and the endpoint list in `pmt-data-layer/api-endpoints.md`.
- Find the BRD requirement IDs in `pmt-domain-model`.
- Note what the API can't do yet; show it disabled / "Not available yet" and tell the user — don't fake it.
- Open BRD questions (§13) not settled by the backend: no invented rules, add `TODO(BRD-Q<n>)`.

## 2. Files to create
```
src/types/domain/risk.ts                    # RiskDto, CreateRiskRequest (mirror backend names)
src/lib/schemas/risk.ts                     # zod schemas matching the request DTOs
src/server/dal/risks.ts                     # one function per endpoint, enum name→number mapping
src/server/actions/risks.ts                 # "use server" create / status change → updateTag
src/mocks/handlers/risks.ts + fixtures      # MSW mocks returning backend-shaped DTOs
src/app/(app)/projects/[projectId]/risks/
    page.tsx  loading.tsx  error.tsx        # list (server component)
    [riskId]/page.tsx                       # detail
src/components/risks/
    risk-table.tsx      # TanStack Table: sortable, filterable, URL-synced filters
    risk-form.tsx       # "use client" RHF + zod, used in create dialog and edit
    risk-dashboard.tsx  # summary tiles (Red / Upcoming / Closed)
src/components/risks/__tests__/*.test.tsx
```

## 3. Wire up
- Add the tab to the project layout tabs and, if global, to the sidebar nav.
- Gate create/edit buttons with `<Can resource=... action=...>` (see `pmt-rbac`) and match any backend role gate.
- Add the entity to global search results renderer (SRC-01) and notification event map if applicable.
- Add a "History" tab using the shared `<AuditTrail entityRef=...>` component (AUD-01) and
  `<CommentThread>` if the entity supports comments.

## 4. Standard list page features
Search box, filters in URL, sortable columns, pagination or virtual scroll, bulk select where useful,
empty state with "Create <entity>" CTA, export later (not in BRD scope yet).

## 5. Done means
- `npm run lint`, `npx tsc --noEmit`, `npm test` pass.
- Works against the local PMS API (`dotnet run --project src/ProjectManagementPlatform.API` in `../project-management-platform-api`) and with mocks;
  screens checked in the browser at 1280px and 1440px widths.
- Loading, empty, error and no-permission states all exist.
- Requirement IDs referenced in component comments.
