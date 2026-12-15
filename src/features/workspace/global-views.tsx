"use client";

import { useQueries } from "@tanstack/react-query";
import {
  CheckCheck,
  Plus,
  Search as SearchIcon,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Lozenge, UserAvatar } from "@/components/shared/indicators";
import { ConfirmDialog, PageHeader, Panel, Meta } from "@/components/shared/page";
import { StatTile } from "@/components/shared/stat-tile";
import { EmptyState, ErrorState, LimitationNote, TableSkeleton } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { ProgressBar, Skeleton } from "@/components/ui/misc";
import { Dialog, DialogContent, Tooltip } from "@/components/ui/overlays";
import { Can, useCan } from "@/features/auth/session-context";
import { useAnnouncements, useCreateAnnouncement, useExecutiveDashboard } from "@/features/dashboards/api";
import { CountTabs } from "@/features/governance/shared";
import { notificationHref, useMarkAllRead, useMarkNotificationRead, useNotifications } from "@/features/notifications/api";
import { useProjects } from "@/features/projects/api";
import { SEARCH_GROUPS, searchResultHref, useGlobalSearch } from "@/features/search/api";
import { useUserMap } from "@/features/users/api";
import { toPlainText } from "@/lib/rich-text";
import { Icons, type AppIcon } from "@/lib/ui/icons";
import { api } from "@/lib/api/client";
import { NotificationEventType } from "@/lib/api/enums";
import type { ProjectDashboard, ProjectManagerDashboard } from "@/lib/api/types";
import { formatDate, formatDateTime, formatPercent, formatRelative } from "@/lib/format";
import { qk } from "@/lib/query-keys";
import { useDeleteRecord } from "@/lib/api/use-delete";
import { healthTone, type Tone } from "@/lib/ui/semantic";
import { useUrlState } from "@/lib/use-url-state";
import { cn } from "@/lib/utils";

/* -------------------------------- Dashboards ------------------------------- */

/** DSH-01 executive view plus DSH-02 health for every project. */
export function DashboardsView() {
  const { data: exec, error: execError } = useExecutiveDashboard();
  const { data: projects, isLoading, error, refetch } = useProjects();
  const list = useMemo(() => projects ?? [], [projects]);
  const pm = useQueries({
    queries: list.map((p) => ({
      queryKey: qk.pmDashboard(p.id),
      queryFn: ({ signal }: { signal: AbortSignal }) => api.get<ProjectManagerDashboard>(`dashboards/project-manager/${p.id}`, undefined, signal),
    })),
  });
  const dash = useQueries({
    queries: list.map((p) => ({
      queryKey: qk.projectDashboard(p.id),
      queryFn: ({ signal }: { signal: AbortSignal }) => api.get<ProjectDashboard>(`projects/${p.id}/dashboard`, undefined, signal),
    })),
  });
  const [sort, setSort] = useState<"health" | "name" | "end">("health");

  const rows = list
    .map((p, i) => ({ p, pm: pm[i]?.data, d: dash[i]?.data }))
    .sort((a, b) =>
      sort === "name"
        ? a.p.name.localeCompare(b.p.name)
        : sort === "end"
          ? a.p.endDate.localeCompare(b.p.endDate)
          : (b.pm?.projectHealth === "At Risk" ? 1 : 0) - (a.pm?.projectHealth === "At Risk" ? 1 : 0) || (b.pm?.scheduleVarianceDays ?? 0) - (a.pm?.scheduleVarianceDays ?? 0),
    );

  const tiles: {
    label: string;
    value: React.ReactNode | undefined;
    icon: AppIcon;
    tone: Tone;
    alert?: boolean;
    bar?: number;
    barTone?: "blue" | "green";
  }[] = [
    { label: "Projects", value: exec?.totalProjects, icon: Icons.folders, tone: "blue" },
    { label: "On time", value: exec?.onTimeProjects, icon: Icons.calendarOk, tone: "green" },
    { label: "Delayed", value: exec?.delayedProjects, icon: Icons.calendarLate, tone: "amber", alert: (exec?.delayedProjects ?? 0) > 0 },
    {
      label: "Budget used",
      value: exec ? formatPercent(exec.budgetUtilizationPercent) : undefined,
      icon: Icons.wallet,
      tone: "violet",
      bar: exec?.budgetUtilizationPercent,
    },
    {
      label: "Team utilisation",
      value: exec ? formatPercent(exec.resourceUtilizationPercent) : undefined,
      icon: Icons.users,
      tone: "sky",
      bar: exec?.resourceUtilizationPercent,
      barTone: "green",
    },
  ];

  return (
    <div className="pb-10">
      <PageHeader title="Dashboards" />
      <div className="flex flex-col gap-4 px-6">
        {execError ? (
          <ErrorState error={execError} />
        ) : (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            {tiles.map((t) => (
              <StatTile key={t.label} label={t.label} value={t.value} icon={t.icon} tone={t.tone} alert={t.alert} bar={t.bar} barTone={t.barTone} />
            ))}
          </div>
        )}

        <Panel
          title="Project health"
          icon={Icons.health}
          tone="red"
          actions={
            <Select aria-label="Sort projects" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} className="h-7 w-auto text-xs">
              <option value="health">At risk first</option>
              <option value="end">End date</option>
              <option value="name">Name</option>
            </Select>
          }
        >
          {error ? (
            <ErrorState error={error} onRetry={() => refetch()} />
          ) : isLoading ? (
            <TableSkeleton rows={5} cols={6} />
          ) : rows.length === 0 ? (
            <EmptyState title="No projects" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-[13px]">
                <thead className="border-b border-line text-left text-xs text-slate-500">
                  <tr>
                    <th scope="col" className="px-4 py-2 font-medium">Project</th>
                    <th scope="col" className="w-28 px-3 py-2 font-medium">Health</th>
                    <th scope="col" className="w-40 px-3 py-2 font-medium">Progress</th>
                    <th scope="col" className="w-32 px-3 py-2 font-medium">Schedule</th>
                    <th scope="col" className="w-24 px-3 py-2 text-right font-medium">Risks</th>
                    <th scope="col" className="w-24 px-3 py-2 text-right font-medium">Issues</th>
                    <th scope="col" className="w-28 px-3 py-2 text-right font-medium">Budget used</th>
                    <th scope="col" className="w-28 px-3 py-2 font-medium">Ends</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ p, pm: h, d }) => (
                    <tr key={p.id} className="border-b border-slate-100 last:border-b-0 hover:bg-slate-50">
                      <td className="px-4 py-2.5">
                        <Link href={`/projects/${p.id}/summary`} className="font-medium text-slate-900 hover:underline">
                          {p.name}
                        </Link>
                        <p className="text-xs text-slate-500">
                          <Meta>
                            <span>{p.clientName}</span>
                            <span>{p.projectManagerName ?? "No lead"}</span>
                            {p.isOnHold && <span>On hold</span>}
                          </Meta>
                        </p>
                      </td>
                      <td className="px-3 py-2.5">{h ? <Lozenge tone={healthTone[h.projectHealth] ?? "neutral"}>{h.projectHealth}</Lozenge> : <Skeleton className="h-4 w-16" />}</td>
                      <td className="px-3 py-2.5">
                        {d ? (
                          <>
                            <ProgressBar value={d.overallProgressPercent} tone="green" label={`${p.name} progress`} />
                            <span className="text-xs text-slate-600">{formatPercent(d.overallProgressPercent)}</span>
                          </>
                        ) : (
                          <Skeleton className="h-4 w-24" />
                        )}
                      </td>
                      <td className={cn("px-3 py-2.5", (h?.scheduleVarianceDays ?? 0) > 0 ? "font-medium text-red-700" : "text-slate-700")}>
                        {h ? (h.scheduleVarianceDays > 0 ? `${h.scheduleVarianceDays} d behind` : h.scheduleVarianceDays < 0 ? `${-h.scheduleVarianceDays} d ahead` : "On track") : ""}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        <Link href={`/projects/${p.id}/risks`} className="hover:underline">
                          {h?.openRisks ?? "–"}
                        </Link>
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        <Link href={`/projects/${p.id}/issues`} className="hover:underline">
                          {h?.openIssues ?? "–"}
                        </Link>
                      </td>
                      <td className={cn("px-3 py-2.5 text-right tabular-nums", (d?.budgetConsumptionPercent ?? 0) > 100 && "font-medium text-red-700")}>
                        {d ? formatPercent(d.budgetConsumptionPercent) : "–"}
                      </td>
                      <td className="px-3 py-2.5 text-slate-700">{formatDate(p.endDate)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
        <LimitationNote>
          The server marks a project &quot;At Risk&quot; when it has more than 3 open risks, more than 5 open issues, or is behind schedule.
        </LimitationNote>
      </div>
    </div>
  );
}

/* ------------------------------ Announcements ------------------------------ */

/** COL-02 announcements, company-wide or for one project. */
export function AnnouncementsView() {
  const { data, isLoading, error, refetch } = useAnnouncements();
  const { data: projects } = useProjects();
  const users = useUserMap();
  const [creating, setCreating] = useState(false);
  const canDelete = useCan("record.delete");
  const [deleting, setDeleting] = useState<{ id: string; title: string } | null>(null);
  const remove = useDeleteRecord("collaboration/announcements", ["announcements"]);
  const projectName = new Map((projects ?? []).map((p) => [p.id, p.name]));

  return (
    <div className="pb-10">
      <PageHeader
        title="Announcements"
        actions={
          <Can cap="announcement.create">
            <Button variant="primary" onClick={() => setCreating(true)}>
              <Plus aria-hidden /> New announcement
            </Button>
          </Can>
        }
      />
      <div className="px-6">
        {error ? (
          <ErrorState error={error} onRetry={() => refetch()} />
        ) : isLoading ? (
          <Skeleton className="h-40 w-full" />
        ) : !data?.length ? (
          <div className="rounded-card border border-line bg-surface">
            <EmptyState icon={Icons.megaphone} title="No announcements" description="Company and project news will appear here." />
          </div>
        ) : (
          <ul className="flex flex-col gap-3">
            {data.map((a) => {
              const author = users.get(a.createdById)?.fullName ?? "Unknown";
              return (
                <li key={a.id} className="rounded-card border border-line bg-surface px-5 py-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-semibold text-slate-900">{a.title}</h2>
                    <Lozenge tone={a.projectId ? "blue" : "neutral"}>{a.projectId ? projectName.get(a.projectId) ?? "Project" : "Everyone"}</Lozenge>
                    {canDelete && (
                      <Tooltip content="Delete announcement">
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          className="ml-auto text-slate-400 hover:text-red-600"
                          aria-label={`Delete announcement ${a.title}`}
                          onClick={() => setDeleting(a)}
                        >
                          <Trash2 />
                        </Button>
                      </Tooltip>
                    )}
                  </div>
                  <p className="mt-2 whitespace-pre-line text-[13px] leading-6 text-slate-700">{a.body}</p>
                  <p className="mt-3 flex items-center gap-2 text-xs text-slate-500">
                    <UserAvatar name={author} id={a.createdById} size="xs" /> {author}
                    <span title={formatDateTime(a.createdAt)} className="ml-1">{formatRelative(a.createdAt)}</span>
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {creating && <AnnouncementDialog onClose={() => setCreating(false)} />}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete "${deleting?.title ?? "announcement"}"?`}
        description="The announcement is removed for everyone."
        onConfirm={async () => {
          if (!deleting) return;
          await remove.mutateAsync(deleting.id);
          toast.success("Announcement deleted");
        }}
      />
    </div>
  );
}

function AnnouncementDialog({ onClose }: { onClose: () => void }) {
  const create = useCreateAnnouncement();
  const { data: projects } = useProjects();
  const [projectId, setProjectId] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [errors, setErrors] = useState<{ title?: string; body?: string }>({});

  const submit = async () => {
    const next = { title: title.trim().length < 3 ? "Add a headline" : undefined, body: body.trim().length < 3 ? "Write the announcement" : undefined };
    setErrors(next);
    if (next.title || next.body) return;
    try {
      await create.mutateAsync({ projectId: projectId || null, title: title.trim(), body: body.trim() });
      toast.success("Announcement posted");
      onClose();
    } catch {
      // Already reported by the mutation cache (toast); stay open so nothing is lost.
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        size="lg"
        title="New announcement"
        footer={
          <>
            <Button onClick={onClose}>Cancel</Button>
            <Button variant="primary" onClick={submit} loading={create.isPending}>
              Post
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Field label="Audience" htmlFor="an-project">
            <Select id="an-project" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
              <option value="">Everyone</option>
              {projects?.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} team
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Headline" htmlFor="an-title" required error={errors.title}>
            <Input id="an-title" autoFocus value={title} onChange={(e) => setTitle(e.target.value)} />
          </Field>
          <Field label="Message" htmlFor="an-body" required error={errors.body}>
            <Textarea id="an-body" rows={6} value={body} onChange={(e) => setBody(e.target.value)} />
          </Field>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------ Notifications ------------------------------ */

/** NOT-01..03 full notification list (the bell shows the latest few). */
export function NotificationsView() {
  const { data, isLoading, error, refetch } = useNotifications();
  const markRead = useMarkNotificationRead();
  const markAll = useMarkAllRead();
  const router = useRouter();
  const [tab, setTab] = useState<"unread" | "all">("unread");
  const unread = (data ?? []).filter((n) => !n.isRead);
  const rows = tab === "unread" ? unread : data ?? [];

  return (
    <div className="pb-10">
      <PageHeader
        title="Notifications"
        actions={
          unread.length > 0 && (
            <Button onClick={() => markAll.mutate(unread.map((n) => n.id))} loading={markAll.isPending}>
              <CheckCheck aria-hidden /> Mark all as read
            </Button>
          )
        }
      />
      <div className="px-6">
        <CountTabs
          value={tab}
          onChange={setTab}
          tabs={[
            { key: "unread", label: "Unread", count: unread.length },
            { key: "all", label: "All", count: data?.length ?? 0 },
          ]}
        />
        <div className="mt-3 overflow-hidden rounded-card border border-line bg-surface">
          {error ? (
            <ErrorState error={error} onRetry={() => refetch()} />
          ) : isLoading ? (
            <TableSkeleton rows={5} cols={2} />
          ) : rows.length === 0 ? (
            <EmptyState icon={Icons.bell} title={tab === "unread" ? "You're all caught up" : "No notifications yet"} />
          ) : (
            <ul>
              {rows.map((n) => {
                const href = notificationHref(n);
                const open = () => {
                  if (!n.isRead) markRead.mutate(n.id);
                  if (href) router.push(href);
                };
                return (
                  <li key={n.id} className={cn("flex items-start gap-3 border-b border-slate-100 px-4 py-3 last:border-b-0", !n.isRead && "bg-brand-50/40")}>
                    <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.isRead ? "bg-transparent" : "bg-brand-blue")} aria-hidden />
                    <div className="min-w-0 flex-1 text-[13px]">
                      <p className="font-medium text-slate-900">
                        {href ? (
                          <button type="button" onClick={open} className="text-left hover:text-brand-blue hover:underline">
                            {n.title}
                          </button>
                        ) : (
                          n.title
                        )}
                        {!n.isRead && <span className="sr-only"> (unread)</span>}
                      </p>
                      <p className="text-slate-600">{toPlainText(n.message)}</p>
                      <p className="mt-0.5 text-xs text-slate-400">
                        <Meta>
                          <span>{NotificationEventType.label(n.eventType)}</span>
                          <span title={formatDateTime(n.createdAt)}>{formatRelative(n.createdAt)}</span>
                        </Meta>
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      {href && (
                        <Button size="sm" variant="ghost" onClick={open} aria-label={`Open: ${n.title}`}>
                          Open
                        </Button>
                      )}
                      {!n.isRead && (
                        <Button size="sm" variant="ghost" onClick={() => markRead.mutate(n.id)}>
                          Mark read
                        </Button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <LimitationNote className="mt-3">
          Notification preferences aren&apos;t available yet, and the server currently creates notifications for a few events only.
        </LimitationNote>
      </div>
    </div>
  );
}

/* --------------------------------- Search ---------------------------------- */

/** SRC-01 full search results, grouped by type. */
export function SearchView() {
  const url = useUrlState();
  const q = url.get("q");
  const [draft, setDraft] = useState(q);
  const { data, isLoading, error, isFetching } = useGlobalSearch(q);
  const [type, setType] = useState("");
  const counts = new Map<string, number>();
  for (const r of data ?? []) counts.set(r.entityType, (counts.get(r.entityType) ?? 0) + 1);
  const rows = (data ?? []).filter((r) => !type || r.entityType === type);

  return (
    <div className="pb-10">
      <PageHeader title="Search" />
      <div className="mx-6 max-w-3xl">
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            setType("");
            url.set({ q: draft.trim() || null });
          }}
          className="relative"
        >
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <Input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Search projects, work items, documents, people" aria-label="Search" className="h-10 pl-9 text-sm" autoFocus />
        </form>

        {q.trim().length >= 2 && data && data.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Filter results by type">
            <TypeChip active={!type} onClick={() => setType("")} label={`All ${data.length}`} />
            {SEARCH_GROUPS.filter((g) => counts.has(g.type)).map((g) => (
              <TypeChip key={g.type} active={type === g.type} onClick={() => setType(g.type)} label={`${g.label} ${counts.get(g.type)}`} />
            ))}
          </div>
        )}

        <div className="mt-3">
          {q.trim().length < 2 ? (
            <p className="py-8 text-center text-[13px] text-slate-500">Type at least two characters.</p>
          ) : error ? (
            <ErrorState error={error} />
          ) : isLoading ? (
            <TableSkeleton rows={6} cols={2} />
          ) : rows.length === 0 ? (
            <EmptyState icon={Icons.search} title={`No results for “${q}”`} description="Check the spelling or try a shorter term." />
          ) : (
            <ul className={cn("overflow-hidden rounded-card border border-line bg-surface", isFetching && "opacity-70")}>
              {rows.map((r) => (
                <li key={`${r.entityType}-${r.entityId}`} className="border-b border-slate-100 last:border-b-0">
                  <Link href={searchResultHref(r)} className="flex items-start gap-3 px-4 py-2.5 hover:bg-slate-50">
                    <span className="mt-0.5 w-20 shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-center text-[12px] font-medium text-slate-600">
                      {r.entityType === "Task" ? "Work item" : r.entityType === "Employee" ? "Person" : r.entityType}
                    </span>
                    <div className="min-w-0 text-[13px]">
                      <p className="font-medium text-slate-900">{r.title}</p>
                      {r.summary && <p className="truncate text-slate-500">{toPlainText(r.summary)}</p>}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

function TypeChip({ active, onClick, label }: { active: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn("rounded-full border px-2.5 py-0.5 text-xs", active ? "border-brand-blue bg-brand-50 text-brand-700" : "border-slate-300 text-slate-700 hover:bg-slate-50")}
    >
      {label}
    </button>
  );
}
