"use client";

import { Flag, Plus, Rocket, Trash2 } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { StatusBadge } from "@/components/shared/indicators";
import { ConfirmDialog, PageHeader, Panel } from "@/components/shared/page";
import { EmptyState, ErrorState, LimitationNote, TableSkeleton } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form-controls";
import { ProgressBar } from "@/components/ui/misc";
import { Dialog, DialogContent, Tooltip } from "@/components/ui/overlays";
import { Can, useCan } from "@/features/auth/session-context";
import { useMilestones, useProject } from "@/features/projects/api";
import { MilestoneDialog } from "@/features/projects/milestone-dialog";
import { useWorkItems } from "@/features/work-items/api";
import { Icons } from "@/lib/ui/icons";
import { DeploymentStatus, ReleaseStatus } from "@/lib/api/enums";
import type { Milestone, Release } from "@/lib/api/types";
import { useDeleteRecord } from "@/lib/api/use-delete";
import { qk } from "@/lib/query-keys";
import { daysUntil, formatDate, fromInputDate, isOverdue } from "@/lib/format";
import { DONE_STATUSES } from "@/lib/ui/semantic";
import { cn } from "@/lib/utils";
import { useCreateRelease, useReleases } from "./api";

/** REL-01..03 + PRJ-04: releases with progress from linked work items, and their milestones. */
export function ReleasesView() {
  const { projectId } = useParams<{ projectId: string }>();
  const { data: project } = useProject(projectId);
  const { data: releases, isLoading, error, refetch } = useReleases(projectId);
  const { data: items } = useWorkItems(projectId);
  const { data: milestones } = useMilestones(projectId);
  const [creating, setCreating] = useState(false);
  const [editingMs, setEditingMs] = useState<Milestone | "new" | null>(null);
  const canDelete = useCan("record.delete");
  const [deleting, setDeleting] = useState<Release | null>(null);
  const remove = useDeleteRecord("releases", qk.releases(projectId), qk.workItems(projectId), qk.milestones(projectId));

  const unlinked = (milestones ?? []).filter((m) => !m.releaseId);

  return (
    <div className="pb-10">
      <PageHeader
        crumbs={[{ label: "Projects", href: "/projects" }, { label: project?.name ?? "…" }]}
        title="Releases & milestones"
        actions={
          <>
            <Can cap="milestone.manage">
              <Button onClick={() => setEditingMs("new")}>
                <Flag aria-hidden /> Add milestone
              </Button>
            </Can>
            <Can cap="release.manage">
              <Button variant="primary" onClick={() => setCreating(true)}>
                <Plus aria-hidden /> Create release
              </Button>
            </Can>
          </>
        }
      />
      <div className="flex flex-col gap-4 px-6">
        <div className="overflow-hidden rounded-card border border-line bg-surface">
          {error ? (
            <ErrorState error={error} onRetry={() => refetch()} />
          ) : isLoading ? (
            <TableSkeleton rows={4} cols={5} />
          ) : !releases?.length ? (
            <EmptyState icon={Icons.rocket} title="No releases yet" description="Create a release, then set the Fix version on work items to track its progress." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-[13px]">
                <thead className="border-b border-line bg-slate-50/60 text-left text-xs text-slate-500">
                  <tr>
                    <th scope="col" className="w-36 px-4 py-2 font-medium">Version</th>
                    <th scope="col" className="w-32 px-3 py-2 font-medium">Status</th>
                    <th scope="col" className="px-3 py-2 font-medium">Progress</th>
                    <th scope="col" className="w-36 px-3 py-2 font-medium">Release date</th>
                    <th scope="col" className="w-36 px-3 py-2 font-medium">Deployment</th>
                    <th scope="col" className="w-48 px-3 py-2 font-medium">Milestones</th>
                    {canDelete && (
                      <th scope="col" className="w-12 px-2 py-2">
                        <span className="sr-only">Actions</span>
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {releases.map((r) => {
                    const linked = (items ?? []).filter((w) => w.releaseId === r.id);
                    const done = linked.filter((w) => DONE_STATUSES.has(w.status)).length;
                    const ms = (milestones ?? []).filter((m) => m.releaseId === r.id);
                    const shipped = r.releaseStatus === "Deployed";
                    const late = !shipped && isOverdue(r.releaseDate);
                    const left = daysUntil(r.releaseDate);
                    return (
                      <tr key={r.id} className="border-b border-slate-100 align-top last:border-b-0">
                        <td className="px-4 py-3">
                          <span className="flex items-center gap-2 font-semibold text-slate-900">
                            <Rocket className="size-4 text-slate-400" aria-hidden /> {r.version}
                          </span>
                        </td>
                        <td className="px-3 py-3">
                          <StatusBadge status={r.releaseStatus} label={ReleaseStatus.label(r.releaseStatus)} />
                        </td>
                        <td className="px-3 py-3">
                          {linked.length === 0 ? (
                            <span className="text-slate-500">No work items</span>
                          ) : (
                            <div className="max-w-xs">
                              <ProgressBar value={(done / linked.length) * 100} tone="green" label={`${r.version} progress`} />
                              <Link href={`/projects/${projectId}/items?release=${r.id}`} className="mt-1 block text-xs text-slate-600 hover:underline">
                                {done} of {linked.length} work items done
                              </Link>
                            </div>
                          )}
                        </td>
                        <td className={cn("px-3 py-3", late ? "text-red-700" : "text-slate-700")}>
                          {formatDate(r.releaseDate)}
                          {!shipped && left !== null && (
                            <span className="block text-xs">{late ? `${-left} days late` : left === 0 ? "Today" : `In ${left} days`}</span>
                          )}
                          {r.productionDate && <span className="block text-xs text-slate-500">Live {formatDate(r.productionDate)}</span>}
                        </td>
                        <td className="px-3 py-3">
                          <StatusBadge status={r.deploymentStatus} label={DeploymentStatus.label(r.deploymentStatus)} />
                        </td>
                        <td className="px-3 py-3">
                          {ms.length === 0 ? (
                            <span className="text-slate-400">—</span>
                          ) : (
                            <ul className="flex flex-col gap-1">
                              {ms.map((m) => (
                                <li key={m.id}>
                                  <MilestoneChip m={m} onEdit={() => setEditingMs(m)} />
                                </li>
                              ))}
                            </ul>
                          )}
                        </td>
                        {canDelete && (
                          <td className="px-2 py-2.5 text-center">
                            <Tooltip content="Delete release">
                              <Button
                                size="icon-sm"
                                variant="ghost"
                                className="text-slate-400 hover:text-red-600"
                                aria-label={`Delete release ${r.version}`}
                                onClick={() => setDeleting(r)}
                              >
                                <Trash2 />
                              </Button>
                            </Tooltip>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {unlinked.length > 0 && (
          <Panel title="Milestones not tied to a release" icon={Icons.flag} tone="amber" bodyClassName="flex flex-wrap gap-2 p-4">
            {unlinked.map((m) => (
              <MilestoneChip key={m.id} m={m} onEdit={() => setEditingMs(m)} />
            ))}
          </Panel>
        )}
        <LimitationNote>
          Release and deployment status can&apos;t be changed yet: the server has no endpoint for updating a release.
        </LimitationNote>
      </div>
      {creating && <CreateReleaseDialog projectId={projectId} onClose={() => setCreating(false)} />}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete release ${deleting?.version ?? ""}?`}
        description="The release is removed. Its work items stay in the project without a fix version."
        onConfirm={async () => {
          if (!deleting) return;
          await remove.mutateAsync(deleting.id);
          toast.success(`Release ${deleting.version} deleted`);
        }}
      />
      {editingMs && <MilestoneDialog projectId={projectId} milestone={editingMs === "new" ? undefined : editingMs} onClose={() => setEditingMs(null)} />}
    </div>
  );
}

function MilestoneChip({ m, onEdit }: { m: Milestone; onEdit: () => void }) {
  const late = m.status !== "Achieved" && m.status !== "Cancelled" && isOverdue(m.dueDate);
  return (
    <button
      type="button"
      onClick={onEdit}
      className="flex items-center gap-1.5 rounded-md border border-line px-2 py-1 text-left text-xs hover:bg-slate-50"
    >
      <Flag className={cn("size-3.5", m.status === "Achieved" ? "text-emerald-600" : late ? "text-red-600" : "text-slate-400")} aria-hidden />
      <span className="font-medium text-slate-800">{m.name}</span>
      <span className={late ? "text-red-700" : "text-slate-500"}>{formatDate(m.dueDate)}</span>
      {m.status === "Achieved" && <span className="sr-only">(achieved)</span>}
      {late && <span className="sr-only">(overdue)</span>}
    </button>
  );
}

function CreateReleaseDialog({ projectId, onClose }: { projectId: string; onClose: () => void }) {
  const create = useCreateRelease(projectId);
  const { data: releases } = useReleases(projectId);
  const [version, setVersion] = useState("");
  const [date, setDate] = useState("");
  const [errors, setErrors] = useState<{ version?: string; date?: string }>({});

  const submit = async () => {
    const v = version.trim();
    const next = {
      version: !v ? "Enter a version, e.g. 1.4.0" : releases?.some((r) => r.version.toLowerCase() === v.toLowerCase()) ? "This version already exists" : undefined,
      date: date ? undefined : "Choose the planned release date",
    };
    setErrors(next);
    if (next.version || next.date) return;
    try {
      await create.mutateAsync({ version: v, releaseDate: fromInputDate(date)! });
      toast.success(`Release ${v} created`);
      onClose();
    } catch {
      // Already reported by the mutation cache (toast); stay open so nothing is lost.
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        size="sm"
        title="Create release"
        footer={
          <>
            <Button onClick={onClose}>Cancel</Button>
            <Button variant="primary" onClick={submit} loading={create.isPending}>
              Create
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Field label="Version" htmlFor="rl-version" required error={errors.version}>
            <Input id="rl-version" autoFocus value={version} onChange={(e) => setVersion(e.target.value)} placeholder="1.0.0" />
          </Field>
          <Field label="Release date" htmlFor="rl-date" required error={errors.date}>
            <Input id="rl-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>
      </DialogContent>
    </Dialog>
  );
}
