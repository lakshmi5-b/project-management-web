"use client";

import {
  CalendarClock,
  Flag,
  MoreHorizontal,
  Pencil,
  Plus,
} from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { Lozenge, StatusBadge, TypeIcon, UserAvatar } from "@/components/shared/indicators";
import { Orbit } from "@/components/shared/orbit";
import { ConfirmDialog, Panel } from "@/components/shared/page";
import { StatTile } from "@/components/shared/stat-tile";
import { ErrorState } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { ProgressBar, Skeleton } from "@/components/ui/misc";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/overlays";
import { Can, useCan } from "@/features/auth/session-context";
import { ActivityPanel } from "@/features/dashboards/home-view";
import { currentSprint, useSprints } from "@/features/sprints/api";
import { useWorkItems } from "@/features/work-items/api";
import { Icons } from "@/lib/ui/icons";
import { ProjectType, WorkItemStatus, WorkItemType } from "@/lib/api/enums";
import type { Milestone } from "@/lib/api/types";
import { daysUntil, formatAmount, formatDate, formatPercent, formatShortDate, isOverdue } from "@/lib/format";
import { DONE_STATUSES, healthTone, toneSolid, workItemStatusTone } from "@/lib/ui/semantic";
import { cn } from "@/lib/utils";
import { useDeleteMilestone, useMilestones, usePmDashboard, useProject, useProjectDashboard } from "./api";
import { MilestoneDialog } from "./milestone-dialog";
import { ProjectFormDialog } from "./project-form-dialog";

/** PRJ-03 project dashboard plus PM health (DSH-02), milestones (PRJ-04) and recent activity. */
export function SummaryView() {
  const { projectId } = useParams<{ projectId: string }>();
  const { data: project, error, refetch } = useProject(projectId);
  const { data: dash } = useProjectDashboard(projectId);
  const { data: pm } = usePmDashboard(projectId);
  const [editing, setEditing] = useState(false);

  if (error) return <ErrorState error={error} onRetry={() => refetch()} />;

  const schedule = pm
    ? pm.scheduleVarianceDays > 0
      ? `${pm.scheduleVarianceDays} days behind schedule`
      : pm.scheduleVarianceDays < 0
        ? `${-pm.scheduleVarianceDays} days ahead of schedule`
        : "On schedule"
    : null;

  return (
    <div className="pb-10">
      {/* The project's one orbit: overall progress, drawn once on load. */}
      <header className="border-b border-line bg-hero px-6 pb-5 pt-4">
        <nav aria-label="Breadcrumb" className="mb-3 text-[13px] text-slate-500">
          <Link href="/projects" className="hover:text-slate-800 hover:underline">
            Projects
          </Link>
        </nav>
        <div className="flex flex-wrap items-center gap-6">
          <Orbit value={dash?.overallProgressPercent} size={124} label="Project progress">
            {dash ? (
              <>
                <span className="block text-[29px] font-semibold leading-none tracking-[-0.02em] text-ink tabular-nums">
                  {Math.round(dash.overallProgressPercent)}
                  <span className="text-[17px] font-medium text-slate-500">%</span>
                </span>
                <span className="mt-1 block text-[12px] text-slate-500">complete</span>
              </>
            ) : (
              <Skeleton className="h-7 w-12" />
            )}
          </Orbit>

          <div className="min-w-0 flex-1">
            {project ? (
              <h1 className="flex min-w-0 items-baseline gap-3 text-[29px] font-semibold leading-9 tracking-[-0.02em] text-ink">
                <span className="truncate">{project.name}</span>
                {project.key && (
                  <span className="shrink-0 rounded-control bg-canvas px-1.5 text-[14px] font-semibold tracking-normal text-slate-600 tabular-nums">
                    {project.key}
                  </span>
                )}
              </h1>
            ) : (
              <Skeleton className="h-8 w-72" />
            )}
            {project && (
              <dl className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[13px] text-slate-600">
                <div className="flex items-center gap-1.5">
                  <dt className="sr-only">Status</dt>
                  <dd className="flex gap-1.5">
                    <StatusBadge status={project.status} />
                    {project.isOnHold && <Lozenge tone="amber">On hold</Lozenge>}
                  </dd>
                </div>
                <div className="flex gap-1">
                  <dt>Client</dt>
                  <dd className="font-medium text-slate-800">{project.clientName}</dd>
                </div>
                <div className="flex gap-1">
                  <dt>Type</dt>
                  <dd className="font-medium text-slate-800">{ProjectType.label(project.projectType)}</dd>
                </div>
                <div className="flex items-center gap-1.5">
                  <dt>Lead</dt>
                  <dd className="flex items-center gap-1.5 font-medium text-slate-800">
                    <UserAvatar name={project.projectManagerName} id={project.projectManagerId} size="xs" />
                    {project.projectManagerName ?? "Unassigned"}
                  </dd>
                </div>
                <div className="flex gap-1">
                  <dt>Timeline</dt>
                  <dd className={cn("font-medium", isOverdue(project.endDate) && project.status !== "Completed" ? "text-red-700" : "text-slate-800")}>
                    {formatDate(project.startDate)} – {formatDate(project.endDate)}
                  </dd>
                </div>
              </dl>
            )}
            {pm && (
              <p className="mt-3 flex items-center gap-2 text-[13px] text-slate-700">
                <Lozenge tone={healthTone[pm.projectHealth] ?? "neutral"}>{pm.projectHealth}</Lozenge>
                {schedule}
              </p>
            )}
          </div>

          <Can cap="project.edit">
            <Button onClick={() => setEditing(true)} disabled={!project} className="self-start">
              <Pencil aria-hidden /> Edit details
            </Button>
          </Can>
        </div>

        {/* Each figure gets its own hue, so the strip reads at a glance; red only when it needs action. */}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
          <StatTile label="Open work items" icon={Icons.listChecks} tone="blue" value={dash?.pendingTasks} href={`/projects/${projectId}/items?done=hide`} />
          <StatTile label="Open risks" icon={Icons.shieldWarning} tone="orange" value={dash?.openRisks} href={`/projects/${projectId}/risks`} alert={(dash?.openRisks ?? 0) > 0} />
          <StatTile label="Open issues" icon={Icons.alert} tone="violet" value={dash?.openIssues} href={`/projects/${projectId}/issues`} alert={(dash?.openIssues ?? 0) > 0} />
          <StatTile
            label="Budget used"
            icon={Icons.wallet}
            tone="green"
            value={dash ? formatPercent(dash.budgetConsumptionPercent) : undefined}
            sub={project ? `${formatAmount(project.budgetConsumed)} of ${formatAmount(project.budget)}` : undefined}
            alert={(dash?.budgetConsumptionPercent ?? 0) > 100}
          />
          <StatTile label="Team utilisation" icon={Icons.users} tone="sky" value={dash ? formatPercent(dash.resourceUtilizationPercent) : undefined} />
          <StatTile label="Milestones due" icon={Icons.flag} tone="amber" value={dash?.upcomingMilestones} />
        </div>
      </header>

      <div className="grid gap-4 px-6 pt-5 xl:grid-cols-3">
        <div className="flex flex-col gap-4 xl:col-span-2">
          <NeedsAttention projectId={projectId} />
          <div className="grid gap-4 lg:grid-cols-2">
            <StatusOverview projectId={projectId} />
            <TypeOverview projectId={projectId} />
          </div>
          <ActiveSprint projectId={projectId} />
        </div>

        <div className="flex flex-col gap-4">
          <Milestones projectId={projectId} />
          <ActivityPanel projectId={projectId} take={15} />
        </div>
      </div>

      {editing && project && <ProjectFormDialog project={project} onClose={() => setEditing(false)} />}
    </div>
  );
}

/** Work that needs someone now: overdue, due within three days, or unassigned in a running sprint. */
function NeedsAttention({ projectId }: { projectId: string }) {
  const { data: items, isLoading } = useWorkItems(projectId);
  const { data: sprints } = useSprints(projectId);
  const sprint = currentSprint(sprints);
  const rows = useMemo(() => {
    const open = (items ?? []).filter((w) => !DONE_STATUSES.has(w.status));
    const out: { item: (typeof open)[number]; reason: string; tone: "red" | "amber" | "neutral" }[] = [];
    for (const w of open) {
      const d = w.dueDate ? daysUntil(w.dueDate) : null;
      if (d !== null && d < 0) out.push({ item: w, reason: `Overdue by ${-d} day${d === -1 ? "" : "s"}`, tone: "red" });
      else if (d !== null && d <= 3) out.push({ item: w, reason: d === 0 ? "Due today" : `Due in ${d} day${d === 1 ? "" : "s"}`, tone: "amber" });
      else if (sprint && w.sprintId === sprint.id && !w.assigneeId) out.push({ item: w, reason: "No assignee in the running sprint", tone: "neutral" });
    }
    const rank = { red: 0, amber: 1, neutral: 2 };
    return out.sort((a, b) => rank[a.tone] - rank[b.tone]).slice(0, 6);
  }, [items, sprint]);

  return (
    <Panel title="Needs attention" icon={Icons.warning} tone="amber" bodyClassName="py-1">
      {isLoading ? (
        <Skeleton className="m-4 h-16" />
      ) : rows.length === 0 ? (
        <p className="px-4 py-3 text-[13px] text-slate-600">Nothing is overdue or due in the next three days.</p>
      ) : (
        <ul>
          {rows.map(({ item, reason, tone }) => (
            <li key={item.id}>
              <Link
                href={`/projects/${projectId}/board?item=${item.id}`}
                className="flex items-center gap-3 px-4 py-2 text-[13px] hover:bg-canvas"
              >
                <TypeIcon type={item.itemType} />
                <span className="w-20 shrink-0 font-medium tabular-nums text-slate-500">{item.taskCode}</span>
                <span className="min-w-0 flex-1 truncate text-slate-900">{item.title}</span>
                <span
                  className={cn(
                    "shrink-0 text-[12px] font-medium",
                    tone === "red" ? "text-red-700" : tone === "amber" ? "text-amber-800" : "text-slate-500",
                  )}
                >
                  {reason}
                </span>
                <UserAvatar name={item.assigneeName} id={item.assigneeId} size="xs" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function StatusOverview({ projectId }: { projectId: string }) {
  const { data: items, isLoading } = useWorkItems(projectId);
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const w of items ?? []) m.set(w.status, (m.get(w.status) ?? 0) + 1);
    return WorkItemStatus.names.map((s) => ({ status: s, count: m.get(s) ?? 0 })).filter((c) => c.count > 0);
  }, [items]);
  const total = items?.length ?? 0;
  return (
    <Panel title="Status overview" icon={Icons.chartPie} tone="blue" bodyClassName="px-4 py-3">
      {isLoading ? (
        <Skeleton className="h-28 w-full" />
      ) : total === 0 ? (
        <p className="py-4 text-[13px] text-slate-500">No work items yet.</p>
      ) : (
        <>
          {/* One stacked bar, then a labelled list: the list carries the numbers so colour isn't the only cue. */}
          <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full" aria-hidden>
            {counts.map((c) => (
              <span key={c.status} className={toneSolid[workItemStatusTone[c.status] ?? "neutral"]} style={{ width: `${(c.count / total) * 100}%` }} />
            ))}
          </div>
          <ul className="mt-3 flex flex-col gap-1.5">
            {counts.map((c) => (
              <li key={c.status} className="flex items-center gap-2 text-[13px]">
                <span className={cn("size-2.5 rounded-sm", toneSolid[workItemStatusTone[c.status] ?? "neutral"])} aria-hidden />
                <Link href={`/projects/${projectId}/items?status=${c.status}`} className="text-slate-700 hover:underline">
                  {WorkItemStatus.label(c.status)}
                </Link>
                <span className="ml-auto tabular-nums text-slate-900">{c.count}</span>
                <span className="w-10 text-right text-xs tabular-nums text-slate-500">{formatPercent((c.count / total) * 100)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Panel>
  );
}

function TypeOverview({ projectId }: { projectId: string }) {
  const { data: items, isLoading } = useWorkItems(projectId);
  const rows = useMemo(
    () =>
      WorkItemType.names
        .map((t) => {
          const of = (items ?? []).filter((w) => w.itemType === t);
          return { type: t, total: of.length, done: of.filter((w) => DONE_STATUSES.has(w.status)).length };
        })
        .filter((r) => r.total > 0),
    [items],
  );
  return (
    <Panel title="Work by type" icon={Icons.shapes} tone="violet" bodyClassName="px-4 py-3">
      {isLoading ? (
        <Skeleton className="h-28 w-full" />
      ) : rows.length === 0 ? (
        <p className="py-4 text-[13px] text-slate-500">No work items yet.</p>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {rows.map((r) => (
            <li key={r.type} className="text-[13px]">
              <div className="flex items-center gap-2">
                <TypeIcon type={r.type} />
                <Link href={`/projects/${projectId}/items?type=${r.type}`} className="text-slate-700 hover:underline">
                  {WorkItemType.label(r.type)}
                </Link>
                <span className="ml-auto text-xs tabular-nums text-slate-500">
                  {r.done} of {r.total} done
                </span>
              </div>
              <ProgressBar value={(r.done / r.total) * 100} tone="green" className="mt-1.5" label={`${WorkItemType.label(r.type)} completion`} />
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function ActiveSprint({ projectId }: { projectId: string }) {
  const { data: sprints } = useSprints(projectId);
  const { data: items } = useWorkItems(projectId);
  const sprint = currentSprint(sprints);
  if (!sprint) {
    return (
      <Panel title="Active sprint" icon={Icons.lightning} tone="green" bodyClassName="px-4 py-3">
        <p className="text-[13px] text-slate-500">
          No sprint is running.{" "}
          <Link href={`/projects/${projectId}/backlog`} className="text-brand-blue hover:underline">
            Plan one in the backlog
          </Link>
          .
        </p>
      </Panel>
    );
  }
  const inSprint = (items ?? []).filter((w) => w.sprintId === sprint.id);
  const done = inSprint.filter((w) => DONE_STATUSES.has(w.status));
  const pts = inSprint.reduce((s, w) => s + (w.storyPoints ?? 0), 0);
  const donePts = done.reduce((s, w) => s + (w.storyPoints ?? 0), 0);
  const left = daysUntil(sprint.endDate);
  const sprintPct = pts ? (donePts / pts) * 100 : inSprint.length ? (done.length / inSprint.length) * 100 : 0;
  return (
    <Panel
      title={`Active sprint: ${sprint.name}`}
      icon={Icons.lightning}
      tone="green"
      actions={
        <Link href={`/projects/${projectId}/board`} className="text-[13px] text-brand-blue hover:underline">
          Open board
        </Link>
      }
      bodyClassName="px-4 py-3"
    >
      <div className="flex items-center gap-4">
      <Orbit value={sprintPct} size={56} label="Sprint progress">
        <span className="text-[13px] font-semibold tabular-nums text-ink">{Math.round(sprintPct)}%</span>
      </Orbit>
      <div className="min-w-0 flex-1">
      {sprint.goal && <p className="mb-2 text-[13px] text-slate-700">{sprint.goal}</p>}
      <div className="flex flex-wrap gap-x-6 gap-y-1 text-[13px] text-slate-600">
        <span className="flex items-center gap-1.5">
          <CalendarClock className="size-3.5" aria-hidden />
          {formatShortDate(sprint.startDate)} – {formatShortDate(sprint.endDate)}
          {left !== null && (
            <span className="ml-2 text-slate-500">{left >= 0 ? `${left} day${left === 1 ? "" : "s"} left` : "Ended"}</span>
          )}
        </span>
        <span>
          {done.length} of {inSprint.length} items done
        </span>
        <span>
          {donePts} of {pts} points
        </span>
      </div>
      </div>
      </div>
    </Panel>
  );
}

function Milestones({ projectId }: { projectId: string }) {
  const { data, isLoading } = useMilestones(projectId);
  const canManage = useCan("milestone.manage");
  const remove = useDeleteMilestone(projectId);
  const [editing, setEditing] = useState<Milestone | "new" | null>(null);
  const [deleting, setDeleting] = useState<Milestone | null>(null);
  const sorted = [...(data ?? [])].sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  return (
    <Panel
      title="Milestones"
      icon={Icons.flag}
      tone="sky"
      actions={
        canManage && (
          <Button size="sm" variant="ghost" onClick={() => setEditing("new")}>
            <Plus aria-hidden /> Add
          </Button>
        )
      }
      bodyClassName="py-1"
    >
      {isLoading ? (
        <Skeleton className="m-4 h-20" />
      ) : sorted.length === 0 ? (
        <p className="px-4 py-3 text-[13px] text-slate-500">No milestones yet.</p>
      ) : (
        <ul>
          {sorted.map((m) => {
            const late = m.status !== "Achieved" && m.status !== "Cancelled" && isOverdue(m.dueDate);
            return (
              <li key={m.id} className="group flex items-start gap-2.5 px-4 py-2 hover:bg-slate-50">
                <Flag className={cn("mt-0.5 size-4 shrink-0", m.status === "Achieved" ? "text-emerald-600" : late ? "text-red-600" : "text-slate-400")} aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-medium text-slate-900">{m.name}</p>
                  <p className={cn("text-xs", late ? "text-red-700" : "text-slate-500")}>
                    {m.status === "Achieved" ? `Achieved ${formatDate(m.completedDate)}` : `${late ? "Overdue, was due" : "Due"} ${formatDate(m.dueDate)}`}
                  </p>
                </div>
                <StatusBadge status={m.status} />
                {canManage && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button size="icon-sm" variant="ghost" aria-label={`Actions for ${m.name}`}>
                        <MoreHorizontal />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onSelect={() => setEditing(m)}>Edit</DropdownMenuItem>
                      <DropdownMenuItem danger onSelect={() => setDeleting(m)}>
                        Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {editing && (
        <MilestoneDialog projectId={projectId} milestone={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />
      )}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete milestone?"
        description={`"${deleting?.name}" will be removed from this project.`}
        onConfirm={async () => {
          if (deleting) await remove.mutateAsync(deleting.id);
        }}
      />
    </Panel>
  );
}
