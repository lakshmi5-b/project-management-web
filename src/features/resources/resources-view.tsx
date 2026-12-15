"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { MoreHorizontal, Plus } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { DataTable } from "@/components/data-table/data-table";
import { Lozenge, UserAvatar } from "@/components/shared/indicators";
import { PageHeader, Panel } from "@/components/shared/page";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form-controls";
import { Dialog, DialogContent, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/overlays";
import { useCan, useSession } from "@/features/auth/session-context";
import { CountTabs, SearchBox } from "@/features/governance/shared";
import { useEnsureMember, useProjectMembers, useProjects } from "@/features/projects/api";
import { useActiveUsers } from "@/features/users/api";
import { Icons } from "@/lib/ui/icons";
import type { Resource } from "@/lib/api/types";
import { errorMessage } from "@/lib/api/client";
import { fromInputDate } from "@/lib/format";
import { useUrlState } from "@/lib/use-url-state";
import { parseTags } from "@/lib/utils";
import { LeaveRow, RequestLeaveDialog } from "@/features/leave/leave-view";
import { useLeave } from "@/features/leave/api";
import { useAllocate, useResources } from "./api";

// The API's total allocation adds up every allocation ever made, ignoring dates, so it isn't shown
// (no allocation column, no over-allocated tab) until it's calculated from the dates.
type Tab = "all" | "bench";
const inTab = (r: Resource, t: Tab) => (t === "bench" ? r.isOnBench : true);

/** RES-01..04: resource registry, bench, allocation and leave. */
export function ResourcesView() {
  const url = useUrlState();
  const highlight = url.get("user");
  const { data, isLoading, error, refetch } = useResources();
  const canAssign = useCan("resource.assign");
  const [tab, setTab] = useState<Tab>("all");
  const [q, setQ] = useState("");
  const [allocating, setAllocating] = useState<Resource | null>(null);
  const columns = useResourceColumns(canAssign, setAllocating, url.set);
  // ?user= may hold a resource profile id or a user id.
  const activeRowId = (data ?? []).find((r) => r.id === highlight || r.userId === highlight)?.id ?? null;

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (data ?? []).filter(
      (r) =>
        inTab(r, tab) &&
        (!needle ||
          r.fullName.toLowerCase().includes(needle) ||
          (r.skills ?? "").toLowerCase().includes(needle) ||
          (r.department ?? "").toLowerCase().includes(needle) ||
          (r.designation ?? "").toLowerCase().includes(needle)),
    );
  }, [data, tab, q]);

  return (
    <div className="pb-10">
      <PageHeader title="Resources" />
      <div className="grid gap-4 px-6 2xl:grid-cols-[1fr_380px]">
        <div className="min-w-0">
          <CountTabs
            value={tab}
            onChange={setTab}
            tabs={[
              { key: "all", label: "Everyone", count: data?.length ?? 0 },
              { key: "bench", label: "On bench", count: (data ?? []).filter((r) => inTab(r, "bench")).length },
            ]}
          />
          <div className="py-3">
            <SearchBox value={q} onChange={setQ} placeholder="Search name, skill or department" />
          </div>
          {error ? (
            <div className="rounded-card border border-line bg-surface">
              <ErrorState error={error} onRetry={() => refetch()} />
            </div>
          ) : isLoading ? (
            <div className="rounded-card border border-line bg-surface">
              <TableSkeleton rows={6} cols={5} />
            </div>
          ) : (
            <DataTable
              tableId="resources"
              label="Resources"
              data={rows}
              columns={columns}
              getRowId={(r) => r.id}
              activeRowId={activeRowId}
              selectable
              exportName="resources"
              empty={
                <EmptyState icon={Icons.users} title={data?.length ? "No one matches" : "No resource profiles yet"} description={data?.length ? "Try another tab or search." : undefined} />
              }
            />
          )}
        </div>
        <LeavePanel resources={data ?? []} />
      </div>
      {allocating && <AllocateDialog resource={allocating} onClose={() => setAllocating(null)} />}
    </div>
  );
}

/** Resource registry columns. */
function useResourceColumns(
  canAssign: boolean,
  onAllocate: (r: Resource) => void,
  setUrl: ReturnType<typeof useUrlState>["set"],
): ColumnDef<Resource, unknown>[] {
  return useMemo<ColumnDef<Resource, unknown>[]>(
    () => [
      {
        id: "person",
        header: "Person",
        size: 220,
        accessorFn: (r) => r.fullName,
        sortingFn: "text",
        cell: ({ row }) => {
          const r = row.original;
          return (
            <div className="flex items-center gap-2.5">
              <UserAvatar name={r.fullName} id={r.userId} size="md" />
              <div className="min-w-0">
                <p className="truncate font-medium text-slate-900">{r.fullName}</p>
                <p className="truncate text-xs text-slate-500">{r.designation ?? "—"}</p>
              </div>
              {r.isOnBench && <Lozenge tone="amber">Bench</Lozenge>}
              {!r.isAvailable && <Lozenge tone="muted">Unavailable</Lozenge>}
            </div>
          );
        },
        meta: { label: "Person", grow: true },
      },
      {
        id: "department",
        header: "Department",
        size: 128,
        accessorFn: (r) => r.department ?? undefined,
        sortingFn: "text",
        sortUndefined: "last",
        cell: ({ row }) => <span className="text-slate-700">{row.original.department ?? "—"}</span>,
        meta: { label: "Department", csv: (r) => r.department ?? "" },
      },
      {
        id: "skills",
        header: "Skills",
        size: 220,
        accessorFn: (r) => r.skills ?? "",
        sortingFn: "text",
        cell: ({ row }) => {
          const r = row.original;
          const tags = parseTags(r.skills);
          return (
            <div className="whitespace-normal py-0.5">
              <div className="flex flex-wrap gap-1">
                {tags.slice(0, 6).map((s) => (
                  <span key={s} className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-700">
                    {s}
                  </span>
                ))}
                {tags.length === 0 && <span className="text-slate-400">—</span>}
              </div>
              {r.certifications && <p className="mt-1 text-xs text-slate-500">Certified: {r.certifications}</p>}
            </div>
          );
        },
        meta: { label: "Skills", csv: (r) => parseTags(r.skills).join(", ") },
      },
      {
        id: "experience",
        header: "Experience",
        size: 96,
        accessorFn: (r) => r.experienceYears,
        sortingFn: "basic",
        cell: ({ row }) => <span className="tabular-nums text-slate-700">{row.original.experienceYears} yrs</span>,
        meta: { label: "Experience (years)" },
      },
      {
        id: "designation",
        header: "Designation",
        size: 176,
        accessorFn: (r) => r.designation ?? undefined,
        sortingFn: "text",
        sortUndefined: "last",
        cell: ({ row }) => <span className="text-slate-700">{row.original.designation ?? ""}</span>,
        meta: { label: "Designation", defaultHidden: true, csv: (r) => r.designation ?? "" },
      },
      {
        id: "certifications",
        header: "Certifications",
        size: 220,
        accessorFn: (r) => r.certifications ?? "",
        sortingFn: "text",
        cell: ({ row }) => <span className="text-slate-700">{row.original.certifications ?? ""}</span>,
        meta: { label: "Certifications", defaultHidden: true },
      },
      {
        id: "actions",
        header: () => <span className="sr-only">Actions</span>,
        size: 48,
        enableSorting: false,
        enableHiding: false,
        enableResizing: false,
        cell: ({ row }) => {
          if (!canAssign) return null;
          const r = row.original;
          return (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="icon-sm" variant="ghost" aria-label={`Actions for ${r.fullName}`}>
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => onAllocate(r)}>Allocate to project</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setUrl({ user: r.userId })}>View leave</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          );
        },
        meta: { label: "Actions", csv: () => "", actions: true },
      },
    ],
    [canAssign, onAllocate, setUrl],
  );
}

function AllocateDialog({ resource, onClose }: { resource: Resource; onClose: () => void }) {
  const allocate = useAllocate();
  const { data: projects } = useProjects();
  const [projectId, setProjectId] = useState("");
  const { data: members, isLoading: loadingMembers } = useProjectMembers(projectId);
  const ensureMember = useEnsureMember();
  const [pct, setPct] = useState("50");
  const [start, setStart] = useState(new Date().toISOString().slice(0, 10));
  const [end, setEnd] = useState("");
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});

  const submit = async () => {
    const n = Number(pct);
    const next = {
      project: projectId ? undefined : "Choose a project",
      pct: Number.isFinite(n) && n > 0 && n <= 100 ? undefined : "Enter 1 to 100",
      start: start ? undefined : "Choose a start date",
      end: end && end < start ? "End date can't be before the start" : undefined,
    };
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;
    try {
      await allocate.mutateAsync({ projectId, resourceProfileId: resource.id, allocationPercentage: n, startDate: fromInputDate(start)!, endDate: fromInputDate(end) });
    } catch {
      return; // Already reported by the mutation cache (toast); stay open so nothing is lost.
    }
    toast.success(`${resource.fullName} allocated at ${n}%`);
    // Allocation alone doesn't let them open the project: they also need to be a member.
    try {
      const joined = await ensureMember.mutateAsync({ projectId, userId: resource.userId, members: members ?? [] });
      if (joined) toast.success(`${resource.fullName} added to the project team`);
    } catch (e) {
      toast.warning(`${resource.fullName} is allocated but couldn't be added to the project team: ${errorMessage(e)}`);
    }
    onClose();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        title={`Allocate ${resource.fullName}`}
        description="Share of their working time on this project, from the start date until the end date (or open-ended)."
        footer={
          <>
            <Button onClick={onClose}>Cancel</Button>
            <Button variant="primary" onClick={submit} loading={allocate.isPending || ensureMember.isPending} disabled={!!projectId && loadingMembers}>
              Allocate
            </Button>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Project" htmlFor="al-project" required error={errors.project} className="sm:col-span-2">
            <Select id="al-project" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
              <option value="">Choose a project</option>
              {projects?.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Allocation %" htmlFor="al-pct" required error={errors.pct}>
            <Input id="al-pct" inputMode="numeric" value={pct} onChange={(e) => setPct(e.target.value)} />
          </Field>
          <div />
          <Field label="From" htmlFor="al-start" required error={errors.start}>
            <Input id="al-start" type="date" value={start} onChange={(e) => setStart(e.target.value)} />
          </Field>
          <Field label="Until" htmlFor="al-end" error={errors.end} hint="Leave empty if open-ended">
            <Input id="al-end" type="date" value={end} onChange={(e) => setEnd(e.target.value)} />
          </Field>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/**
 * RES-05 leave, next to the registry: one person's leave (approvers can pick anyone). Deciding on
 * requests happens on the Leave page, where the full queue is.
 */
function LeavePanel({ resources }: { resources: Resource[] }) {
  const me = useSession();
  const url = useUrlState();
  const canManage = useCan("leave.manage");
  const { data: users } = useActiveUsers();
  const selected = canManage ? url.get("user") || me.id : me.id;
  // ?user= may hold a resource profile id (from search) rather than a user id.
  const userId = resources.find((r) => r.id === selected)?.userId ?? selected;
  const { data: leave, isLoading, error, refetch } = useLeave(userId);
  const [requesting, setRequesting] = useState(false);
  const name = users.find((u) => u.id === userId)?.fullName ?? "";

  return (
    <Panel
      title="Leave"
      icon={Icons.calendarOff}
      tone="sky"
      actions={
        <div className="flex items-center gap-1">
          {userId === me.id && (
            <Button size="sm" variant="ghost" onClick={() => setRequesting(true)}>
              <Plus aria-hidden /> Request leave
            </Button>
          )}
          <Button size="sm" variant="ghost" asChild>
            <Link href="/leave">Open</Link>
          </Button>
        </div>
      }
      className="self-start"
      bodyClassName="py-2"
    >
      {canManage && (
        <div className="px-4 pb-2">
          <Select aria-label="Person" value={userId} onChange={(e) => url.set({ user: e.target.value === me.id ? null : e.target.value })}>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.id === me.id ? `${u.fullName} (you)` : u.fullName}
              </option>
            ))}
          </Select>
        </div>
      )}
      {error ? (
        <ErrorState error={error} onRetry={() => refetch()} className="py-6" />
      ) : isLoading ? (
        <TableSkeleton rows={3} cols={2} />
      ) : !leave?.length ? (
        <EmptyState icon={Icons.calendarOff} title="No leave recorded" description={userId === me.id ? undefined : `${name} has no leave on record.`} className="py-8" />
      ) : (
        <ul aria-label={`Leave for ${userId === me.id ? "you" : name}`}>
          {leave.map((l) => (
            <LeaveRow key={l.id} leave={l} />
          ))}
        </ul>
      )}
      {requesting && <RequestLeaveDialog onClose={() => setRequesting(false)} />}
    </Panel>
  );
}
