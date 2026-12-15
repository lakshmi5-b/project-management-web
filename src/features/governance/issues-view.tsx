"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import type { ColumnDef } from "@tanstack/react-table";
import { Plus } from "lucide-react";
import { useParams } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { DataTable } from "@/components/data-table/data-table";
import { deleteColumn } from "@/components/data-table/delete-column";
import { UserAvatar } from "@/components/shared/indicators";
import { ConfirmDialog, PageHeader } from "@/components/shared/page";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { Dialog, DialogContent } from "@/components/ui/overlays";
import { Can, useCan } from "@/features/auth/session-context";
import { useProject } from "@/features/projects/api";
import { useActiveUsers, useUserMap } from "@/features/users/api";
import { Icons } from "@/lib/ui/icons";
import { IssueSeverity, IssueStatus } from "@/lib/api/enums";
import type { Issue, User } from "@/lib/api/types";
import { formatDate, fromInputDate, isOverdue } from "@/lib/format";
import { useDeleteRecord } from "@/lib/api/use-delete";
import { qk } from "@/lib/query-keys";
import { cn } from "@/lib/utils";
import { useCreateIssue, useIssueStatus, useIssues } from "./api";
import { CountTabs, LevelText, SearchBox, StatusMenu } from "./shared";

type IssueStatusName = keyof typeof IssueStatus.def;
type Tab = "open" | "Resolved" | "Closed" | "all";
const DONE = new Set(["Resolved", "Closed"]);
const inTab = (i: Issue, t: Tab) => (t === "all" ? true : t === "open" ? !DONE.has(i.status) : i.status === t);
const severityRank: Record<string, number> = { Critical: 4, High: 3, Medium: 2, Low: 1 };
const statusRank = new Map<string, number>(IssueStatus.names.map((s, i) => [s, i]));

/** ISS-01..03: issue log with owner, severity, due date, status workflow and resolution. */
export function IssuesView() {
  const { projectId } = useParams<{ projectId: string }>();
  const { data: project } = useProject(projectId);
  const { data: issues, isLoading, error, refetch } = useIssues(projectId);
  const users = useUserMap();
  const setStatus = useIssueStatus(projectId);
  const moveIssue = setStatus.mutate;
  const canManage = useCan("issue.manage");
  const [tab, setTab] = useState<Tab>("open");
  const [q, setQ] = useState("");
  const [creating, setCreating] = useState(false);
  const [resolving, setResolving] = useState<{ issue: Issue; status: IssueStatusName } | null>(null);

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (issues ?? [])
      .filter((i) => inTab(i, tab) && (!needle || i.description.toLowerCase().includes(needle) || i.issueCode.toLowerCase().includes(needle)))
      .sort((a, b) => (severityRank[b.severity] ?? 0) - (severityRank[a.severity] ?? 0));
  }, [issues, tab, q]);

  const change = useCallback(
    (issue: Issue, status: IssueStatusName) => {
      // Resolving or closing asks for the resolution (ISS-03); other moves apply straight away.
      if (DONE.has(status) && !issue.resolution) {
        setResolving({ issue, status });
        return;
      }
      moveIssue({ id: issue.id, status }, { onSuccess: () => toast.success(`${issue.issueCode} moved to ${IssueStatus.label(status)}`) });
    },
    [moveIssue],
  );
  const baseColumns = useIssueColumns(users, canManage, change);
  const canDelete = useCan("record.delete");
  const [deleting, setDeleting] = useState<Issue | null>(null);
  const remove = useDeleteRecord("issues", qk.issues(projectId));
  const columns = useMemo(
    () => (canDelete ? [...baseColumns, deleteColumn<Issue>((i) => i.issueCode, setDeleting)] : baseColumns),
    [baseColumns, canDelete],
  );

  return (
    <div className="pb-10">
      <PageHeader
        crumbs={[{ label: "Projects", href: "/projects" }, { label: project?.name ?? "…" }]}
        title="Issues"
        actions={
          <Can cap="issue.create">
            <Button variant="primary" onClick={() => setCreating(true)}>
              <Plus aria-hidden /> Raise issue
            </Button>
          </Can>
        }
      />
      <div className="px-6">
        <CountTabs
          value={tab}
          onChange={setTab}
          tabs={(["open", "Resolved", "Closed", "all"] as const).map((t) => ({
            key: t,
            label: t === "open" ? "Open" : t === "all" ? "All" : t,
            count: (issues ?? []).filter((i) => inTab(i, t)).length,
          }))}
        />
        <div className="py-3">
          <SearchBox value={q} onChange={setQ} placeholder="Search issues" />
        </div>
        {error ? (
          <div className="rounded-card border border-line bg-surface">
            <ErrorState error={error} onRetry={() => refetch()} />
          </div>
        ) : isLoading ? (
          <div className="rounded-card border border-line bg-surface">
            <TableSkeleton rows={5} cols={5} />
          </div>
        ) : (
          <DataTable
            tableId="issues"
            label="Issues"
            data={rows}
            columns={columns}
            getRowId={(i) => i.id}
            selectable
            exportName={`${project?.name ?? "project"}-issues`.replace(/\s+/g, "-").toLowerCase()}
            empty={
              <EmptyState
                icon={Icons.alert}
                title={issues?.length ? "No issues in this view" : "No issues raised"}
                description={issues?.length ? "Try another tab or clear the search." : "Raise an issue when something is blocking delivery today."}
              />
            }
          />
        )}
      </div>
      {creating && <CreateIssueDialog projectId={projectId} onClose={() => setCreating(false)} />}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.issueCode ?? "issue"}?`}
        description="The issue is removed from the log for everyone."
        onConfirm={async () => {
          if (!deleting) return;
          await remove.mutateAsync(deleting.id);
          toast.success(`${deleting.issueCode} deleted`);
        }}
      />
      {resolving && (
        <ResolveDialog
          issue={resolving.issue}
          status={resolving.status}
          onClose={() => setResolving(null)}
          onSubmit={async (resolution) => {
            try {
              await setStatus.mutateAsync({ id: resolving.issue.id, status: resolving.status, resolution });
              toast.success(`${resolving.issue.issueCode} ${resolving.status === "Closed" ? "closed" : "resolved"}`);
              setResolving(null);
            } catch {
              // Already reported by the mutation cache (toast); stay open so nothing is lost.
            }
          }}
        />
      )}
    </div>
  );
}

/** Issue log columns. Rows arrive sorted by severity, most severe first. */
function useIssueColumns(
  users: Map<string, User>,
  canManage: boolean,
  onChange: (issue: Issue, status: IssueStatusName) => void,
): ColumnDef<Issue, unknown>[] {
  return useMemo<ColumnDef<Issue, unknown>[]>(() => {
    const ownerName = (i: Issue) => (i.ownerId ? users.get(i.ownerId)?.fullName : undefined);
    return [
      {
        id: "key",
        header: "Key",
        size: 88,
        accessorFn: (i) => i.issueCode,
        sortingFn: "alphanumeric",
        cell: ({ row }) => <span className="font-medium tabular-nums text-xs text-slate-500">{row.original.issueCode}</span>,
        meta: { label: "Key" },
      },
      {
        id: "description",
        header: "Issue",
        size: 280,
        accessorFn: (i) => i.description,
        sortingFn: "text",
        cell: ({ row }) => {
          const i = row.original;
          return (
            <div className="whitespace-normal py-0.5">
              <p className="text-slate-900">{i.description}</p>
              {i.resolution && (
                <p className="mt-1 text-xs text-slate-500">
                  <span className="font-medium text-slate-600">Resolution:</span> {i.resolution}
                </p>
              )}
            </div>
          );
        },
        meta: { label: "Issue", grow: true },
      },
      {
        id: "owner",
        header: "Owner",
        size: 168,
        accessorFn: ownerName,
        sortingFn: "text",
        sortUndefined: "last",
        cell: ({ row }) => {
          const name = ownerName(row.original);
          return (
            <span className="flex items-center gap-2">
              <UserAvatar name={name ?? null} id={row.original.ownerId} size="xs" />
              <span className={cn("truncate", !name && "text-slate-500")}>{name ?? "No owner"}</span>
            </span>
          );
        },
        meta: { label: "Owner", csv: (i) => ownerName(i) ?? "" },
      },
      {
        id: "severity",
        header: "Severity",
        size: 104,
        accessorFn: (i) => i.severity,
        sortingFn: (a, b) => (severityRank[a.original.severity] ?? 0) - (severityRank[b.original.severity] ?? 0),
        sortDescFirst: true,
        cell: ({ row }) => <LevelText level={row.original.severity} />,
        meta: { label: "Severity", csv: (i) => IssueSeverity.label(i.severity) },
      },
      {
        id: "due",
        header: "Due",
        size: 112,
        accessorFn: (i) => i.dueDate ?? undefined,
        sortingFn: "text",
        sortUndefined: "last",
        cell: ({ row }) => {
          const i = row.original;
          const late = !DONE.has(i.status) && isOverdue(i.dueDate);
          return (
            <span className={cn("block", late ? "font-medium text-red-700" : "text-slate-700")}>
              {formatDate(i.dueDate, "")}
              {late && <span className="block text-xs font-normal">Overdue</span>}
            </span>
          );
        },
        meta: { label: "Due date", csv: (i) => i.dueDate?.slice(0, 10) ?? "" },
      },
      {
        id: "status",
        header: "Status",
        size: 144,
        accessorFn: (i) => i.status,
        sortingFn: (a, b) => (statusRank.get(a.original.status) ?? 0) - (statusRank.get(b.original.status) ?? 0),
        cell: ({ row }) => {
          const i = row.original;
          return (
            <StatusMenu status={i.status as IssueStatusName} options={IssueStatus.options} disabled={!canManage} label={i.issueCode} onChange={(s) => onChange(i, s)} />
          );
        },
        meta: { label: "Status", csv: (i) => IssueStatus.label(i.status) },
      },
      {
        id: "resolution",
        header: "Resolution",
        size: 240,
        accessorFn: (i) => i.resolution ?? "",
        sortingFn: "text",
        cell: ({ row }) => <span className="text-slate-600">{row.original.resolution ?? ""}</span>,
        meta: { label: "Resolution", defaultHidden: true },
      },
    ];
  }, [users, canManage, onChange]);
}

function ResolveDialog({
  issue,
  status,
  onClose,
  onSubmit,
}: {
  issue: Issue;
  status: IssueStatusName;
  onClose: () => void;
  onSubmit: (resolution: string) => Promise<void>;
}) {
  const [text, setText] = useState("");
  const [pending, setPending] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        size="sm"
        title={`${status === "Closed" ? "Close" : "Resolve"} ${issue.issueCode}`}
        footer={
          <>
            <Button onClick={onClose}>Cancel</Button>
            <Button
              variant="primary"
              loading={pending}
              onClick={async () => {
                if (text.trim().length < 3) {
                  setErr("Say how it was resolved");
                  return;
                }
                setPending(true);
                try {
                  await onSubmit(text.trim());
                } finally {
                  setPending(false);
                }
              }}
            >
              {status === "Closed" ? "Close issue" : "Resolve"}
            </Button>
          </>
        }
      >
        <Field label="Resolution" htmlFor="iss-res" required error={err ?? undefined}>
          <Textarea id="iss-res" rows={4} autoFocus value={text} onChange={(e) => setText(e.target.value)} aria-invalid={err ? true : undefined} />
        </Field>
      </DialogContent>
    </Dialog>
  );
}

const schema = z.object({
  description: z.string().trim().min(5, "Describe the issue in a sentence").max(1000),
  ownerId: z.string(),
  severity: z.enum(IssueSeverity.tuple),
  dueDate: z.string(),
});
type Values = z.infer<typeof schema>;

function CreateIssueDialog({ projectId, onClose }: { projectId: string; onClose: () => void }) {
  const create = useCreateIssue(projectId);
  const { data: users } = useActiveUsers();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { description: "", ownerId: "", severity: "Medium", dueDate: "" } });

  const onSubmit = async (v: Values) => {
    try {
      const i = await create.mutateAsync({
        description: v.description.trim(),
        ownerId: v.ownerId || null,
        severity: v.severity,
        dueDate: fromInputDate(v.dueDate),
      });
      toast.success(`${i.issueCode} raised`);
      onClose();
    } catch {
      // Already reported by the mutation cache (toast); stay open so nothing is lost.
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        title="Raise issue"
        footer={
          <>
            <Button onClick={onClose}>Cancel</Button>
            <Button variant="primary" type="submit" form="issue-form" loading={isSubmitting}>
              Raise issue
            </Button>
          </>
        }
      >
        <form id="issue-form" onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4 sm:grid-cols-2">
          <Field label="Issue" htmlFor="is-desc" required error={errors.description?.message} className="sm:col-span-2">
            <Textarea id="is-desc" rows={3} autoFocus {...register("description")} aria-invalid={errors.description ? true : undefined} />
          </Field>
          <Field label="Owner" htmlFor="is-owner">
            <Select id="is-owner" {...register("ownerId")}>
              <option value="">No owner</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.fullName}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Severity" htmlFor="is-sev">
            <Select id="is-sev" {...register("severity")}>
              {IssueSeverity.options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Due date" htmlFor="is-due">
            <Input id="is-due" type="date" {...register("dueDate")} />
          </Field>
        </form>
      </DialogContent>
    </Dialog>
  );
}
