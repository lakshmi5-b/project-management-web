"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { StatusBadge, TypeIcon, UserAvatar } from "@/components/shared/indicators";
import { ConfirmDialog, PageHeader, Meta } from "@/components/shared/page";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { Dialog, DialogContent, Tooltip } from "@/components/ui/overlays";
import { Can, useCan, useSession } from "@/features/auth/session-context";
import { useAllWorkItems } from "@/features/dashboards/api";
import { CountTabs } from "@/features/governance/shared";
import { useProject, useProjects } from "@/features/projects/api";
import { useApproverCandidates } from "@/features/projects/members-api";
import { useUserMap } from "@/features/users/api";
import { useWorkItems } from "@/features/work-items/api";
import { Icons } from "@/lib/ui/icons";
import { ApprovalArea, ApprovalStatus } from "@/lib/api/enums";
import type { Approval, WorkItem } from "@/lib/api/types";
import { formatDateTime, formatRelative } from "@/lib/format";
import { useDeleteRecord } from "@/lib/api/use-delete";
import { qk } from "@/lib/query-keys";
import { useApprovals, useAllApprovals, useCreateApproval, useDecideApproval } from "./api";

type Tab = "mine" | "requested" | "all";
type AreaName = keyof typeof ApprovalArea.def;

/** APR-01..03 for one project. */
export function ProjectApprovalsView() {
  const { projectId } = useParams<{ projectId: string }>();
  const { data: project } = useProject(projectId);
  const { data, isLoading, error, refetch } = useApprovals(projectId);
  const { data: items } = useWorkItems(projectId);
  return (
    <ApprovalsLayout
      crumbs={[{ label: "Projects", href: "/projects" }, { label: project?.name ?? "…" }]}
      approvals={data ?? []}
      items={items ?? []}
      isLoading={isLoading}
      error={error}
      onRetry={() => refetch()}
      projectId={projectId}
    />
  );
}

/** Cross-project approvals inbox. There is no "my approvals" endpoint, so this reads every project's list. */
export function ApprovalsInboxView() {
  const { data: projects, isLoading: pLoading, error: pError } = useProjects();
  const { approvals, isLoading, error } = useAllApprovals(projects);
  const { items } = useAllWorkItems(projects);
  return (
    <ApprovalsLayout
      approvals={approvals}
      items={items}
      isLoading={pLoading || isLoading}
      error={pError ?? error}
      projectNames={new Map((projects ?? []).map((p) => [p.id, p.name]))}
    />
  );
}

function ApprovalsLayout({
  crumbs,
  approvals,
  items,
  isLoading,
  error,
  onRetry,
  projectId,
  projectNames,
}: {
  crumbs?: { label: string; href?: string }[];
  approvals: Approval[];
  items: WorkItem[];
  isLoading: boolean;
  error: unknown;
  onRetry?: () => void;
  projectId?: string;
  projectNames?: Map<string, string>;
}) {
  const me = useSession();
  const users = useUserMap();
  const [tab, setTab] = useState<Tab>("mine");
  const [status, setStatus] = useState("");
  const [deciding, setDeciding] = useState<Approval | null>(null);
  const [requesting, setRequesting] = useState(false);
  const canDelete = useCan("record.delete");
  const [deleting, setDeleting] = useState<Approval | null>(null);
  const remove = useDeleteRecord("approvals");
  const qc = useQueryClient();
  const itemById = useMemo(() => new Map(items.map((w) => [w.id, w])), [items]);

  const inTab = (a: Approval, t: Tab) =>
    t === "mine" ? a.approverId === me.id && a.status === "Pending" : t === "requested" ? a.requestedById === me.id : true;
  const rows = approvals.filter((a) => inTab(a, tab) && (!status || a.status === status));

  return (
    <div className="pb-10">
      <PageHeader
        crumbs={crumbs}
        title="Approvals"
        actions={
          projectId && (
            <Can cap="approval.request">
              <Button variant="primary" onClick={() => setRequesting(true)}>
                <Plus aria-hidden /> Request approval
              </Button>
            </Can>
          )
        }
      />
      <div className="px-6">
        <CountTabs
          value={tab}
          onChange={setTab}
          tabs={[
            { key: "mine", label: "Waiting for me", count: approvals.filter((a) => inTab(a, "mine")).length },
            { key: "requested", label: "Requested by me", count: approvals.filter((a) => inTab(a, "requested")).length },
            { key: "all", label: "All", count: approvals.length },
          ]}
        />
        <div className="py-3">
          <Select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} className="w-auto min-w-36">
            <option value="">Any status</option>
            {ApprovalStatus.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        </div>
        <div className="overflow-hidden rounded-card border border-line bg-surface">
          {error ? (
            <ErrorState error={error} onRetry={onRetry} />
          ) : isLoading ? (
            <TableSkeleton rows={5} cols={5} />
          ) : rows.length === 0 ? (
            <EmptyState
              icon={Icons.checkCircle}
              title={tab === "mine" ? "Nothing waiting for you" : "No approvals here"}
              description={tab === "mine" ? "Requests assigned to you will show up here." : "Try another tab or status."}
            />
          ) : (
            <ul>
              {rows.map((a) => {
                const item = a.relatedEntityId ? itemById.get(a.relatedEntityId) : undefined;
                const requester = users.get(a.requestedById)?.fullName ?? "Unknown";
                const approver = a.approverId ? users.get(a.approverId)?.fullName ?? "Unknown" : "Unassigned";
                const canDecide = a.status === "Pending" && a.approverId === me.id;
                return (
                  <li key={a.id} className="flex flex-wrap items-start gap-x-4 gap-y-2 border-b border-slate-100 px-4 py-3 last:border-b-0">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-700">{ApprovalArea.label(a.area)}</span>
                        <p className="text-[13px] font-medium text-slate-900">{a.title}</p>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        <Meta>
                          {projectNames && <span>{projectNames.get(a.projectId) ?? "Project"}</span>}
                          <span>
                            Requested by {requester} <span title={formatDateTime(a.createdAt)}>{formatRelative(a.createdAt)}</span>
                          </span>
                          <span>Approver {approver}</span>
                        </Meta>
                      </p>
                      {item && (
                        <Link href={`/items/${item.id}`} className="mt-1.5 inline-flex items-center gap-1.5 text-[13px] text-slate-700 hover:underline">
                          <TypeIcon type={item.itemType} />
                          <span className="font-medium tabular-nums text-xs text-slate-500">{item.taskCode}</span>
                          {item.title}
                        </Link>
                      )}
                      {a.comments && a.status !== "Pending" && (
                        <p className="mt-1.5 border-l-2 border-line pl-2 text-[13px] text-slate-600">
                          {a.comments}
                          {a.decidedAt && <span className="ml-1 text-xs text-slate-400">· {formatRelative(a.decidedAt)}</span>}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={a.status} />
                      {canDecide && (
                        <Button size="sm" variant="primary" onClick={() => setDeciding(a)}>
                          Review
                        </Button>
                      )}
                      <UserAvatar name={approver} id={a.approverId} size="sm" />
                      {canDelete && (
                        <Tooltip content="Delete approval">
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            className="text-slate-400 hover:text-red-600"
                            aria-label={`Delete approval ${a.title}`}
                            onClick={() => setDeleting(a)}
                          >
                            <Trash2 />
                          </Button>
                        </Tooltip>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
      {deciding && <DecideDialog approval={deciding} item={deciding.relatedEntityId ? itemById.get(deciding.relatedEntityId) : undefined} onClose={() => setDeciding(null)} />}
      {requesting && projectId && <RequestDialog projectId={projectId} onClose={() => setRequesting(false)} />}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete this approval?"
        description={deleting ? `"${deleting.title}" is removed for the requester and the approver.` : ""}
        onConfirm={async () => {
          if (!deleting) return;
          await remove.mutateAsync(deleting.id);
          qc.invalidateQueries({ queryKey: qk.approvals(deleting.projectId) });
          toast.success("Approval deleted");
        }}
      />
    </div>
  );
}

function DecideDialog({ approval, item, onClose }: { approval: Approval; item?: WorkItem; onClose: () => void }) {
  const decide = useDecideApproval(approval.projectId);
  const [comments, setComments] = useState("");
  const [err, setErr] = useState<string | null>(null);

  const submit = async (status: "Approved" | "Rejected" | "Returned") => {
    // A rejection or return without a reason leaves the requester guessing.
    if (status !== "Approved" && comments.trim().length < 3) {
      setErr("Add a comment so the requester knows what to change");
      return;
    }
    try {
      await decide.mutateAsync({ id: approval.id, status, comments: comments.trim() });
      toast.success(`${ApprovalStatus.label(status)}: ${approval.title}`);
      onClose();
    } catch {
      // Already reported by the mutation cache (toast); stay open so nothing is lost.
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        title="Review approval"
        description={`${ApprovalArea.label(approval.area)}: ${approval.title}`}
        footer={
          <>
            <Button onClick={() => submit("Returned")} disabled={decide.isPending}>
              Return for changes
            </Button>
            <Button variant="danger" onClick={() => submit("Rejected")} disabled={decide.isPending}>
              Reject
            </Button>
            <Button variant="primary" onClick={() => submit("Approved")} loading={decide.isPending}>
              Approve
            </Button>
          </>
        }
      >
        {item && (
          <p className="mb-3 flex items-center gap-1.5 text-[13px] text-slate-700">
            <TypeIcon type={item.itemType} /> <span className="font-medium tabular-nums text-xs text-slate-500">{item.taskCode}</span> {item.title}
          </p>
        )}
        <Field label="Comment" htmlFor="ap-comment" error={err ?? undefined} hint="Required when rejecting or returning">
          <Textarea id="ap-comment" rows={4} autoFocus value={comments} onChange={(e) => setComments(e.target.value)} />
        </Field>
      </DialogContent>
    </Dialog>
  );
}

function RequestDialog({ projectId, onClose }: { projectId: string; onClose: () => void }) {
  const create = useCreateApproval(projectId);
  const me = useSession();
  const { approvers, error: membersError } = useApproverCandidates(projectId, me.id);
  const [area, setArea] = useState<AreaName>("Requirements");
  const [title, setTitle] = useState("");
  const [approver, setApprover] = useState("");
  const [errors, setErrors] = useState<{ title?: string; approver?: string }>({});

  const submit = async () => {
    const next = { title: title.trim().length < 3 ? "Say what needs approving" : undefined, approver: approver ? undefined : "Choose an approver" };
    setErrors(next);
    if (next.title || next.approver) return;
    try {
      await create.mutateAsync({ area, title: title.trim(), approverId: approver });
      toast.success("Approval requested");
      onClose();
    } catch {
      // Already reported by the mutation cache (toast); stay open so nothing is lost.
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        title="Request approval"
        footer={
          <>
            <Button onClick={onClose}>Cancel</Button>
            <Button variant="primary" onClick={submit} loading={create.isPending}>
              Send request
            </Button>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Stage" htmlFor="rq-area">
            <Select id="rq-area" value={area} onChange={(e) => setArea(e.target.value as AreaName)}>
              {ApprovalArea.options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label="Approver"
            htmlFor="rq-approver"
            required
            error={errors.approver}
            hint={membersError ? "Couldn't load this project's members, so only administrators are listed." : "A project manager or team lead on this project, or an administrator."}
          >
            <Combobox
              id="rq-approver"
              value={approver}
              onChange={setApprover}
              options={approvers.map((u) => ({ value: u.id, label: `${u.fullName} (${u.approverRole})`, icon: <UserAvatar name={u.fullName} id={u.id} size="xs" />, keywords: [u.userName, u.email] }))}
              placeholder="Choose a person"
              searchPlaceholder="Search people"
              invalid={!!errors.approver}
            />
          </Field>
          <Field label="What needs approving?" htmlFor="rq-title" required error={errors.title} className="sm:col-span-2">
            <Input id="rq-title" autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Sign-off on BRD v1.2" />
          </Field>
        </div>
      </DialogContent>
    </Dialog>
  );
}
