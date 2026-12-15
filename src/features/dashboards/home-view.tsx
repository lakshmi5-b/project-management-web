"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { PriorityIcon, TypeIcon, WorkItemStatusBadge } from "@/components/shared/indicators";
import { PageHeader, Panel } from "@/components/shared/page";
import { StatTile } from "@/components/shared/stat-tile";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/shared/states";
import { Skeleton } from "@/components/ui/misc";
import { useSession } from "@/features/auth/session-context";
import { useProjects } from "@/features/projects/api";
import { useUserMap } from "@/features/users/api";
import { toPlainText } from "@/lib/rich-text";
import { Icons } from "@/lib/ui/icons";
import type { WorkItem } from "@/lib/api/types";
import { daysUntil, formatRelative, formatShortDate } from "@/lib/format";
import { DONE_STATUSES } from "@/lib/ui/semantic";
import { cn } from "@/lib/utils";
import { useActivityFeed, useAllWorkItems, useAnnouncements, useTeamDashboard } from "./api";

type Tab = "open" | "due" | "done";

/** RPT-04 team dashboard + the user's own work across projects. */
export function HomeView() {
  const user = useSession();
  const team = useTeamDashboard(user.id);
  const { data: projects, isLoading: projectsLoading, error: projectsError, refetch } = useProjects();
  const all = useAllWorkItems(projects);
  const [tab, setTab] = useState<Tab>("open");

  const projectName = useMemo(() => new Map((projects ?? []).map((p) => [p.id, p.name])), [projects]);
  const mine = useMemo(() => all.items.filter((w) => w.assigneeId === user.id), [all.items, user.id]);

  const lists: Record<Tab, WorkItem[]> = useMemo(() => {
    const open = mine.filter((w) => !DONE_STATUSES.has(w.status));
    const due = open
      .filter((w) => {
        const d = daysUntil(w.dueDate);
        return d !== null && d <= 7;
      })
      .sort((a, b) => (a.dueDate ?? "").localeCompare(b.dueDate ?? ""));
    const done = mine.filter((w) => DONE_STATUSES.has(w.status));
    return { open, due, done };
  }, [mine]);

  const firstName = user.fullName.split(" ")[0];

  return (
    <div className="mx-auto max-w-7xl pb-10">
      <PageHeader title="For you">
        <p className="mt-1 text-[13px] text-slate-500">
          {firstName}, here&apos;s the work assigned to you across {projects?.length ?? 0} projects.
        </p>
      </PageHeader>

      <div className="grid gap-4 px-6 lg:grid-cols-[1fr_320px]">
        <div className="flex min-w-0 flex-col gap-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <StatTile label="Assigned to me" icon={Icons.clipboard} tone="blue" value={team.isLoading ? undefined : (team.data?.assignedTasks ?? "—")} />
            <StatTile
              label="Due or overdue"
              icon={Icons.calendarDue}
              tone="amber"
              alert={(team.data?.dueTasks ?? 0) > 0}
              value={team.isLoading ? undefined : (team.data?.dueTasks ?? "—")}
            />
            <StatTile label="Completed" icon={Icons.checkCircle} tone="green" value={team.isLoading ? undefined : (team.data?.completedTasks ?? "—")} />
          </div>
          {team.error && !team.data && (
            <p role="alert" className="-mt-2 text-[13px] text-slate-600">
              Couldn&apos;t load your totals.{" "}
              <button type="button" onClick={() => team.refetch()} className="font-medium text-brand-blue hover:underline">
                Try again
              </button>
            </p>
          )}

          <Panel bodyClassName="p-0">
            <div className="flex items-center gap-4 border-b border-line px-4 pt-2.5" role="tablist" aria-label="My work">
              {(
                [
                  ["open", "Open", lists.open.length],
                  ["due", "Due this week", lists.due.length],
                  ["done", "Done", lists.done.length],
                ] as const
              ).map(([key, label, count]) => (
                <button
                  key={key}
                  role="tab"
                  type="button"
                  aria-selected={tab === key}
                  onClick={() => setTab(key)}
                  className={cn(
                    "-mb-px border-b-2 pb-2 text-[13px] font-medium",
                    tab === key ? "border-brand-blue text-brand-blue" : "border-transparent text-slate-600 hover:text-slate-900",
                  )}
                >
                  {label}{" "}
                  <span
                    className={cn(
                      "ml-1 rounded-full px-1.5 text-[11px] font-semibold tabular-nums",
                      tab === key ? "bg-brand-blue text-white" : "bg-slate-100 text-slate-500",
                    )}
                  >
                    {count}
                  </span>
                </button>
              ))}
            </div>
            {projectsError ? (
              <ErrorState error={projectsError} onRetry={() => refetch()} />
            ) : projectsLoading || all.isLoading ? (
              <TableSkeleton rows={5} cols={4} />
            ) : all.error && lists[tab].length === 0 ? (
              <ErrorState error={all.error} onRetry={all.refetch} />
            ) : lists[tab].length === 0 ? (
              <EmptyState
                icon={Icons.inbox}
                title={tab === "done" ? "Nothing completed yet" : "Nothing here"}
                description={
                  tab === "open"
                    ? "Work assigned to you will show up here."
                    : tab === "due"
                      ? "No open work is due in the next 7 days."
                      : "Items you complete will be listed here."
                }
              />
            ) : (
              <ul className="divide-y divide-slate-100">
                {lists[tab].slice(0, 50).map((w) => (
                  <MyWorkRow key={w.id} item={w} projectName={projectName.get(w.projectId)} />
                ))}
              </ul>
            )}
          </Panel>
        </div>

        <aside className="flex flex-col gap-4">
          <AnnouncementsPanel />
          <ActivityPanel />
        </aside>
      </div>
    </div>
  );
}

function MyWorkRow({ item, projectName }: { item: WorkItem; projectName?: string }) {
  const days = daysUntil(item.dueDate);
  const done = DONE_STATUSES.has(item.status);
  return (
    <li>
      <Link
        href={`/projects/${item.projectId}/board?item=${item.id}`}
        className="flex items-center gap-3 px-4 py-2 hover:bg-slate-50"
      >
        <TypeIcon type={item.itemType} />
        <span className="w-20 shrink-0 font-medium tabular-nums text-xs text-slate-500">{item.taskCode}</span>
        <span className="min-w-0 flex-1">
          <span className={cn("block truncate text-[13px] text-slate-900", done && "text-slate-500")}>{item.title}</span>
          <span className="block truncate text-xs text-slate-500">{projectName}</span>
        </span>
        {item.dueDate && (
          <span
            className={cn(
              "hidden shrink-0 text-xs tabular-nums sm:block",
              !done && days !== null && days < 0 ? "font-medium text-red-700" : "text-slate-500",
            )}
          >
            {!done && days !== null && days < 0 ? `Overdue since ${formatShortDate(item.dueDate)}` : formatShortDate(item.dueDate)}
          </span>
        )}
        <PriorityIcon priority={item.priority} />
        <WorkItemStatusBadge status={item.status} className="w-24 justify-center" />
      </Link>
    </li>
  );
}

function AnnouncementsPanel() {
  const { data, isLoading, error, refetch } = useAnnouncements();
  return (
    <Panel
      title="Announcements"
      icon={Icons.megaphone}
      tone="orange"
      actions={
        <Link href="/announcements" className="text-xs text-brand-blue hover:underline">
          View all
        </Link>
      }
      bodyClassName="px-4 py-2"
    >
      {isLoading ? (
        <Skeleton className="my-2 h-10 w-full" />
      ) : error && !data ? (
        <PanelError what="announcements" onRetry={() => refetch()} />
      ) : !data?.length ? (
        <p className="py-3 text-[13px] text-slate-500">No announcements.</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {data.slice(0, 3).map((a) => (
            <li key={a.id} className="py-2">
              <p className="text-[13px] font-medium text-slate-900">{a.title}</p>
              <p className="line-clamp-2 text-[13px] text-slate-600">{a.body}</p>
              <p className="mt-0.5 text-xs text-slate-400">{formatRelative(a.createdAt)}</p>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

export function ActivityPanel({ projectId, take = 12 }: { projectId?: string; take?: number }) {
  const { data, isLoading, error, refetch } = useActivityFeed(projectId, take);
  const users = useUserMap();
  return (
    <Panel title="Recent activity" icon={Icons.activity} tone="violet" bodyClassName="px-4 py-2">
      {isLoading ? (
        <Skeleton className="my-2 h-24 w-full" />
      ) : error && !data ? (
        <PanelError what="recent activity" onRetry={() => refetch()} />
      ) : !data?.length ? (
        <p className="py-3 text-[13px] text-slate-500">No recent activity.</p>
      ) : (
        // About two entries tall; the rest scroll inside the panel. Focusable so keyboard users can scroll it.
        <ul
          tabIndex={0}
          aria-label="Recent activity"
          className="-mr-2 flex max-h-34 flex-col gap-2.5 overflow-y-auto overscroll-contain py-1 pr-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue"
        >
          {data.map((a) => (
            <li key={a.id} className="shrink-0 text-[13px] leading-5">
              <span className="font-medium text-slate-900">
                {(a.userId && users.get(a.userId)?.fullName) || "System"}
              </span>{" "}
              <span className="text-slate-600">{describeActivity(a.entityType, a.action)}</span>
              {a.details && <span className="block truncate text-xs text-slate-500">{toPlainText(a.details)}</span>}
              <span className="block text-xs text-slate-400">{formatRelative(a.createdAt)}</span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/** Compact load error for the side panels, where a full ErrorState would be too tall. */
function PanelError({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <p role="alert" className="py-3 text-[13px] text-slate-600">
      Couldn&apos;t load {what}.{" "}
      <button type="button" onClick={onRetry} className="font-medium text-brand-blue hover:underline">
        Try again
      </button>
    </p>
  );
}

export function describeActivity(entityType: string, action: string): string {
  const entity = entityType.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
  switch (action) {
    case "CommentAdded":
      return "commented on a work item";
    case "Uploaded":
      return `uploaded a ${entity === "task attachment" ? "task attachment" : "document"}`;
    case "Reordered":
      return "reordered the backlog";
    case "Created":
      return `created a ${entity}`;
    default:
      return `${action.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase()} ${entity}`;
  }
}
