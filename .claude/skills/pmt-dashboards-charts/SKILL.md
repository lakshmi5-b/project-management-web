---
name: pmt-dashboards-charts
description: Dashboards and charts for the PMT — executive, project manager, team, project and risk dashboards, KPI tiles, and sprint charts (burndown, burnup, cumulative flow, velocity, sprint report), resource allocation heatmap. Use when building any dashboard, report page, KPI tile, or chart.
---

# Dashboards and charts (RPT, PRJ-03, SPR-04, RSK-03, RES)

Also follow the general `dataviz` skill for chart craft; this skill covers PMT specifics.

## Library
- **Recharts** for charts (client components, `"use client"`). Wrap each chart in
  `src/components/charts/<Name>Chart.tsx` with a typed `data` prop; pages stay server components
  and pass data down.
- Colors from `src/lib/ui/chart-colors.ts`: series 1 brand-blue `#0600FF`, series 2 periwinkle
  `#7897FF`, then slate-500, emerald-500, amber-500. Status-based series use the semantic status map
  from `aapmor-design-system`.

## Dashboards
| Dashboard | Route | API | Tiles / widgets |
|---|---|---|---|
| Executive (RPT-01) | `/dashboard` (Admin, PM, Stakeholder) | `GET /api/dashboards/executive` | totalProjects, onTimeProjects, delayedProjects, budgetUtilizationPercent, resourceUtilizationPercent. Email sharing (RPT-02): not in API yet |
| Project Manager (RPT-03) | `/dashboard` PM tab | `GET /api/dashboards/project-manager/{projectId}` per project | projectHealth, scheduleVarianceDays, openRisks, openIssues |
| Team (RPT-04) | `/my-work` | `GET /api/dashboards/team/{userId}` + my work items | assignedTasks, dueTasks, completedTasks; task list |
| Project (PRJ-03) | `/projects/[projectId]` | `GET /api/projects/{id}/dashboard`, `.../milestones/project/{id}/upcoming` | overallProgressPercent, resourceUtilizationPercent, pendingTasks, openRisks, openIssues, upcomingMilestones, budgetConsumptionPercent, isOnHold |
| Risk (RSK-03) | `/projects/[projectId]/risks` | `GET /api/risks/project/{id}` (count client-side) | Red / Upcoming / Closed counts + impact × probability matrix |
| Resources (RES) | `/resources` | `GET /api/resources` | allocation bars (totalAllocationPercent), bench list (isOnBench), over-allocation flags |

- `/dashboard` picks the view from the user's permissions; users with several roles get tabs.
- Every tile is a `KpiTile` (label, value, delta vs previous period, optional sparkline, link to the filtered list).
- Clicking a number navigates to the list it summarises (e.g. Open Risks → risk register filtered to open).
- The backend computes business metrics (health, variance, utilization); the frontend displays them
  and never re-derives them. Simple counts from a list (e.g. risks by status) are fine client-side.
  Show "—" with a tooltip when a value is missing.

## Sprint charts (SPR-04)
Data: `GET /api/dashboards/sprint/{sprintId}/charts` → `SprintChartsDto`.
- **Burndown**: `burndown` points vs an ideal line from `committedHours` to 0; non-working days shaded.
- **Cumulative flow**: `cumulativeFlowLabels` + `cumulativeFlowCounts` — today these are **current
  counts per status**, not a time series. Show a stacked bar / status distribution until the
  backend returns history; label it honestly.
- **Velocity**: `velocity` per sprint — fetch charts for the last N sprints and plot bars with an average line.
- **Sprint summary tiles**: capacityHours, committedHours, remainingHours, totalStoryPoints, completedStoryPoints.
- **Burnup**, **sprint report** and the "Two Dimensional" chart: no backend data yet — don't
  derive them in the UI; show "Not available yet" and raise with the backend team.

## Rules
- Each chart: title, unit in axis label, tooltip, legend only when > 1 series, an accessible
  data table toggle ("View as table") for screen readers.
- Loading skeleton with the chart's aspect ratio; empty state when no sprint data.
- Date-range and project filters in the URL query string so dashboards are shareable.
