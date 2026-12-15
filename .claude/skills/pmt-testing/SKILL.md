---
name: pmt-testing
description: Testing strategy for the PMT frontend — Vitest + React Testing Library for components and hooks, MSW for API mocks, Playwright for end-to-end flows per role, accessibility checks with axe. Use when writing or running tests, setting up test tooling, or verifying a feature works.
---

# Testing the PMT frontend

## Tooling (install when first needed)
```
npm i -D vitest @vitejs/plugin-react jsdom @testing-library/react @testing-library/user-event @testing-library/jest-dom msw @playwright/test @axe-core/playwright
```
Scripts to add to `package.json`: `"test": "vitest run"`, `"test:watch": "vitest"`, `"e2e": "playwright test"`.
Check `node_modules/next/dist/docs/app/guides/testing/` for current Next.js + Vitest/Playwright setup
before writing config.

## What to test
| Layer | Tool | Examples |
|---|---|---|
| zod schemas, label maps, utils | Vitest | PRJ-01 required fields, date range end ≥ start, allocation sum warnings |
| Client components | Vitest + RTL + MSW | Board card move calls action, form shows field errors, `<Can>` hides actions |
| Server Functions | Vitest (mock DAL) | Returns `fieldErrors` on invalid input, calls `updateTag` |
| Flows | Playwright | Login per role → create project → create story → move on board → close |
| Accessibility | axe in Playwright | No serious violations on main pages; keyboard drag alternative works |

## Conventions
- Tests live next to code in `__tests__/`; e2e in `e2e/`.
- Query by role/label (`getByRole('button', { name: 'Create project' })`), never by class names.
- Fixtures in `src/mocks/fixtures` use the **backend DTO shapes** (GUID ids, enum names as strings,
  `taskCode` etc.). Add a test that request bodies send enum **numbers** (see `pmt-data-layer`).
- E2E runs against the real PMS API locally (`dotnet run --project src/ProjectManagementPlatform.API` in `../project-management-platform-api`,
  fresh SQLite db). Seed users: `admin`, `pm`, `member`; their passwords come from
  `../project-management-platform-api/README.md` into `.env.test.local` — never hard-code them in specs.
  TeamLead and Stakeholder users don't exist in the seed: create them in global setup via
  `POST /api/auth/register`.
- One spec per BRD module; each starts from a role-specific storage state and asserts both
  allowed and hidden/disabled actions.
- Map tests to acceptance criteria in BRD §14 with the requirement ID in the test name,
  e.g. `test("TSK-06 default workflow transitions", ...)`.

## Before saying a feature is done
1. `npm run lint` 2. `npx tsc --noEmit` 3. `npm test` 4. Open the page in the browser and exercise
the happy path plus one denied-permission case. Report anything not run.
