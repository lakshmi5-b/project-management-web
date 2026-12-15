"use client";

import { useQueries } from "@tanstack/react-query";
import { BarChart3, Table2 } from "lucide-react";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { StatusBadge } from "@/components/shared/indicators";
import { PageHeader, Panel } from "@/components/shared/page";
import { EmptyState, ErrorState, LimitationNote } from "@/components/shared/states";
import { Select } from "@/components/ui/form-controls";
import { ProgressBar, Skeleton } from "@/components/ui/misc";
import { useProject } from "@/features/projects/api";
import { Icons } from "@/lib/ui/icons";
import { api } from "@/lib/api/client";
import { WorkItemStatus } from "@/lib/api/enums";
import type { Sprint, SprintCharts } from "@/lib/api/types";
import { formatHours, formatShortDate } from "@/lib/format";
import { qk } from "@/lib/query-keys";
import { useUrlState } from "@/lib/use-url-state";
import { cn } from "@/lib/utils";
import { currentSprint, SPRINT_PHASE_LABEL, sprintPhase, useSprintCharts, useSprints } from "./api";

/*
 * Chart colours (validated with the dataviz palette checker against white):
 * slot 1 blue for the primary series, slot 3 aqua for the second. Aqua is under 3:1 on white,
 * so every chart has a table view and direct labels. The ideal burndown line is a reference,
 * drawn as a dashed neutral stroke rather than a series colour.
 */
const SERIES_1 = "#257de0";
const SERIES_2 = "#00b894";
const REFERENCE = "#94a3b8";
const AXIS = { fontSize: 12, fill: "#64748b" };
const GRID = "#e2e8f0";

/** SPR-07 sprint reports: burndown, status breakdown, velocity and capacity. */
export function SprintReportsView() {
  const { projectId } = useParams<{ projectId: string }>();
  const { data: project } = useProject(projectId);
  const { data: sprints, isLoading, error, refetch } = useSprints(projectId);
  const url = useUrlState();
  const selectedId = url.get("sprint") || currentSprint(sprints)?.id || sprints?.[sprints.length - 1]?.id || null;
  const sprint = sprints?.find((s) => s.id === selectedId) ?? null;

  return (
    <div className="pb-10">
      <PageHeader
        crumbs={[{ label: "Projects", href: "/projects" }, { label: project?.name ?? "…" }]}
        title="Sprint reports"
        actions={
          sprints &&
          sprints.length > 0 && (
            <Select aria-label="Sprint" value={selectedId ?? ""} onChange={(e) => url.set({ sprint: e.target.value })} className="w-60">
              {[...sprints].reverse().map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({SPRINT_PHASE_LABEL[sprintPhase(s)].toLowerCase()})
                </option>
              ))}
            </Select>
          )
        }
      >
        {sprint && (
          <p className="mt-1 flex flex-wrap items-center gap-x-3 text-[13px] text-slate-500">
            <StatusBadge status={sprintPhase(sprint) === "active" ? "Active" : sprintPhase(sprint) === "closed" ? "Closed" : "Planned"} label={SPRINT_PHASE_LABEL[sprintPhase(sprint)]} />
            <span>
              {formatShortDate(sprint.startDate)} – {formatShortDate(sprint.endDate)}
            </span>
            {sprint.goal && <span>Goal: {sprint.goal}</span>}
          </p>
        )}
      </PageHeader>

      <div className="px-6">
        {error ? (
          <ErrorState error={error} onRetry={() => refetch()} />
        ) : isLoading ? (
          <Skeleton className="h-80 w-full" />
        ) : !sprints?.length ? (
          <div className="rounded-card border border-line bg-surface">
            <EmptyState icon={Icons.chart} title="No sprints yet" description="Reports appear once the project has a sprint. Create one from the backlog." />
          </div>
        ) : sprint ? (
          <SprintReport sprint={sprint} sprints={sprints} />
        ) : null}
      </div>
    </div>
  );
}

function SprintReport({ sprint, sprints }: { sprint: Sprint; sprints: Sprint[] }) {
  const { data, isLoading, error, refetch } = useSprintCharts(sprint.id);
  if (error) return <ErrorState error={error} onRetry={() => refetch()} />;
  if (isLoading || !data) return <Skeleton className="h-80 w-full" />;
  return (
    <div className="flex flex-col gap-4">
      <CapacityStrip data={data} />
      <div className="grid gap-4 xl:grid-cols-5">
        <Burndown data={data} sprint={sprint} className="xl:col-span-3" />
        <StatusBreakdown data={data} className="xl:col-span-2" />
      </div>
      <Velocity sprints={sprints} selectedId={sprint.id} />
    </div>
  );
}

function CapacityStrip({ data }: { data: SprintCharts }) {
  const used = data.capacityHours ? (data.committedHours / data.capacityHours) * 100 : 0;
  const over = data.committedHours > data.capacityHours && data.capacityHours > 0;
  const tiles = [
    { label: "Team capacity", value: formatHours(data.capacityHours) },
    {
      label: "Committed",
      value: formatHours(data.committedHours),
      extra: (
        <>
          <ProgressBar value={used} tone={over ? "red" : "blue"} className="mt-2" label="Committed against capacity" />
          <p className={cn("mt-1 text-xs", over ? "font-medium text-red-700" : "text-slate-500")}>
            {Math.round(used)}% of capacity{over ? ", over-committed" : ""}
          </p>
        </>
      ),
    },
    { label: "Remaining", value: formatHours(data.remainingHours) },
    {
      label: "Story points done",
      value: `${data.completedStoryPoints} / ${data.totalStoryPoints}`,
      extra: (
        <ProgressBar
          value={data.totalStoryPoints ? (data.completedStoryPoints / data.totalStoryPoints) * 100 : 0}
          tone="green"
          className="mt-2"
          label="Story points completed"
        />
      ),
    },
  ];
  return (
    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-card border border-line bg-slate-200 lg:grid-cols-4">
      {tiles.map((t) => (
        <div key={t.label} className="bg-surface px-4 py-3">
          <p className="text-xs text-slate-500">{t.label}</p>
          <p className="mt-0.5 text-xl font-semibold tabular-nums text-slate-900">{t.value}</p>
          {t.extra}
        </div>
      ))}
    </div>
  );
}

/** Chart/table switch shared by every report panel (the table is the accessible view). */
function ViewToggle({ table, onChange, name }: { table: boolean; onChange: (t: boolean) => void; name: string }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!table)}
      className="flex items-center gap-1 rounded px-1.5 py-0.5 text-xs text-slate-600 hover:bg-slate-100"
      aria-label={table ? `Show ${name} as chart` : `Show ${name} as table`}
    >
      {table ? <BarChart3 className="size-3.5" aria-hidden /> : <Table2 className="size-3.5" aria-hidden />}
      {table ? "Chart" : "Table"}
    </button>
  );
}

function ChartTooltip({
  active,
  payload,
  label,
  unit,
}: {
  active?: boolean;
  payload?: { name?: string; value?: number | string; color?: string }[];
  label?: string | number;
  unit?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-md border border-line bg-surface px-3 py-2 text-xs shadow-popover">
      <p className="mb-1 text-slate-500">{label}</p>
      {payload.map((p) => (
        <p key={p.name} className="flex items-center gap-2">
          <span className="h-0.5 w-3" style={{ background: p.color }} aria-hidden />
          <span className="font-semibold tabular-nums text-slate-900">
            {p.value}
            {unit}
          </span>
          <span className="text-slate-500">{p.name}</span>
        </p>
      ))}
    </div>
  );
}

function Burndown({ data, sprint, className }: { data: SprintCharts; sprint: Sprint; className?: string }) {
  const [table, setTable] = useState(false);
  const today = new Date().toISOString().slice(0, 10);
  const points = data.burndown.map((p) => ({ day: formatShortDate(p.date), date: p.date.slice(0, 10), ideal: p.idealRemainingHours }));
  // The server only knows today's remaining hours, so we mark that single point instead of a fake line.
  const phase = sprintPhase(sprint);
  const markDate = phase === "closed" ? points[points.length - 1]?.date : phase === "active" ? today : null;
  const mark = markDate ? points.find((p) => p.date === markDate) ?? points[points.length - 1] : null;

  return (
    <Panel title="Burndown (hours)" icon={Icons.trendDown} tone="blue" actions={<ViewToggle table={table} onChange={setTable} name="burndown" />} className={className} bodyClassName="p-4">
      {data.committedHours === 0 ? (
        <p className="py-10 text-center text-[13px] text-slate-500">Add estimates to the sprint&apos;s items to see a burndown.</p>
      ) : table ? (
        <table className="w-full text-[13px]">
          <thead className="text-left text-xs text-slate-500">
            <tr>
              <th className="py-1 font-medium">Day</th>
              <th className="py-1 text-right font-medium">Ideal remaining</th>
              <th className="py-1 text-right font-medium">Actual remaining</th>
            </tr>
          </thead>
          <tbody>
            {points.map((p) => (
              <tr key={p.date} className="border-t border-slate-100">
                <td className="py-1">{p.day}</td>
                <td className="py-1 text-right tabular-nums">{formatHours(p.ideal)}</td>
                <td className="py-1 text-right tabular-nums">{mark && p.date === mark.date ? formatHours(data.remainingHours) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={points} margin={{ top: 8, right: 16, bottom: 0, left: -8 }}>
              <CartesianGrid stroke={GRID} vertical={false} />
              <XAxis dataKey="day" tick={AXIS} tickLine={false} axisLine={{ stroke: GRID }} interval="preserveStartEnd" minTickGap={24} />
              <YAxis tick={AXIS} tickLine={false} axisLine={false} width={44} />
              <Tooltip content={<ChartTooltip unit="h" />} cursor={{ stroke: "#cbd5e1" }} />
              <Line type="linear" dataKey="ideal" name="Ideal" stroke={REFERENCE} strokeWidth={2} strokeDasharray="5 4" dot={false} isAnimationActive={false} />
              {mark && (
                <ReferenceDot
                  x={mark.day}
                  y={data.remainingHours}
                  r={5}
                  fill={SERIES_1}
                  stroke="#fff"
                  strokeWidth={2}
                  label={{ value: `${formatHours(data.remainingHours)} left`, position: "top", fontSize: 12, fill: "#0f172a" }}
                />
              )}
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
      <LimitationNote className="mt-3">
        The server doesn&apos;t keep a daily history of remaining work, so the chart shows the ideal line and today&apos;s
        remaining hours only.
      </LimitationNote>
    </Panel>
  );
}

function StatusBreakdown({ data, className }: { data: SprintCharts; className?: string }) {
  const [table, setTable] = useState(false);
  const rows = WorkItemStatus.names
    .map((s) => ({ status: WorkItemStatus.label(s), count: data.cumulativeFlowCounts[s] ?? 0 }))
    .filter((r) => r.count > 0);
  const total = rows.reduce((s, r) => s + r.count, 0);
  return (
    <Panel title="Work by status (now)" icon={Icons.chartPie} tone="violet" actions={<ViewToggle table={table} onChange={setTable} name="status breakdown" />} className={className} bodyClassName="p-4">
      {total === 0 ? (
        <p className="py-10 text-center text-[13px] text-slate-500">No items in this sprint.</p>
      ) : table ? (
        <table className="w-full text-[13px]">
          <thead className="text-left text-xs text-slate-500">
            <tr>
              <th className="py-1 font-medium">Status</th>
              <th className="py-1 text-right font-medium">Items</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.status} className="border-t border-slate-100">
                <td className="py-1">{r.status}</td>
                <td className="py-1 text-right tabular-nums">{r.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div style={{ height: Math.max(120, rows.length * 34) }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 32, bottom: 0, left: 8 }} barCategoryGap={6}>
              <XAxis type="number" hide allowDecimals={false} />
              <YAxis type="category" dataKey="status" tick={AXIS} tickLine={false} axisLine={false} width={90} />
              <Tooltip content={<ChartTooltip />} cursor={{ fill: "#f1f5f9" }} />
              <Bar dataKey="count" name="Items" fill={SERIES_1} radius={[0, 4, 4, 0]} isAnimationActive={false} label={{ position: "right", fontSize: 12, fill: "#334155" }} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
      <LimitationNote className="mt-3">A snapshot of the sprint today. Status changes over time aren&apos;t recorded by the server yet.</LimitationNote>
    </Panel>
  );
}

/** Velocity across sprints: one charts request per sprint, cached per sprint. */
function Velocity({ sprints, selectedId }: { sprints: Sprint[]; selectedId: string }) {
  const [table, setTable] = useState(false);
  const shown = useMemo(() => sprints.filter((s) => sprintPhase(s) !== "future").slice(-8), [sprints]);
  const results = useQueries({
    queries: shown.map((s) => ({
      queryKey: qk.sprintCharts(s.id),
      queryFn: ({ signal }: { signal: AbortSignal }) => api.get<SprintCharts>(`dashboards/sprint/${s.id}/charts`, undefined, signal),
    })),
  });
  const loading = results.some((r) => r.isLoading);
  const rows = shown.map((s, i) => ({
    id: s.id,
    name: s.name,
    committed: results[i]?.data?.totalStoryPoints ?? 0,
    completed: results[i]?.data?.completedStoryPoints ?? 0,
    closed: sprintPhase(s) === "closed",
  }));
  const closed = rows.filter((r) => r.closed);
  const average = closed.length ? Math.round(closed.reduce((s, r) => s + r.completed, 0) / closed.length) : null;

  return (
    <Panel
      title="Velocity (story points)"
      icon={Icons.gauge}
      tone="green"
      actions={
        <div className="flex items-center gap-3">
          {average !== null && (
            <span className="text-xs text-slate-500">
              Average of {closed.length} closed sprint{closed.length === 1 ? "" : "s"}: <strong className="text-slate-900">{average}</strong>
            </span>
          )}
          <ViewToggle table={table} onChange={setTable} name="velocity" />
        </div>
      }
      bodyClassName="p-4"
    >
      {shown.length === 0 ? (
        <p className="py-10 text-center text-[13px] text-slate-500">Velocity appears once a sprint has started.</p>
      ) : loading ? (
        <Skeleton className="h-56 w-full" />
      ) : table ? (
        <table className="w-full text-[13px]">
          <thead className="text-left text-xs text-slate-500">
            <tr>
              <th className="py-1 font-medium">Sprint</th>
              <th className="py-1 text-right font-medium">Committed</th>
              <th className="py-1 text-right font-medium">Completed</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className={cn("border-t border-slate-100", r.id === selectedId && "font-medium")}>
                <td className="py-1">{r.name}</td>
                <td className="py-1 text-right tabular-nums">{r.committed}</td>
                <td className="py-1 text-right tabular-nums">{r.completed}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="h-60">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows} margin={{ top: 16, right: 8, bottom: 0, left: -16 }} barGap={2} barCategoryGap="28%">
              <CartesianGrid stroke={GRID} vertical={false} />
              <XAxis dataKey="name" tick={AXIS} tickLine={false} axisLine={{ stroke: GRID }} />
              <YAxis tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} />
              <Tooltip content={<ChartTooltip unit=" pts" />} cursor={{ fill: "#f1f5f9" }} />
              <Legend iconType="rect" iconSize={10} wrapperStyle={{ fontSize: 12, color: "#334155" }} />
              <Bar dataKey="committed" name="Committed" fill={SERIES_1} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} label={{ position: "top", fontSize: 11, fill: "#475569" }} />
              <Bar dataKey="completed" name="Completed" fill={SERIES_2} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} label={{ position: "top", fontSize: 11, fill: "#475569" }} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </Panel>
  );
}
