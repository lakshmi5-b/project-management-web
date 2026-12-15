"use client";

import { Check, ChevronDown, Clock, Copy, ExternalLink, MoreHorizontal, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { PriorityIcon, TypeIcon, UserAvatar, WorkItemStatusBadge } from "@/components/shared/indicators";
import { ConfirmDialog } from "@/components/shared/page";
import { ErrorState } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form-controls";
import { ProgressBar, Skeleton, Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/misc";
import {
  Dialog,
  DialogContent,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/overlays";
import { useCan, useSession } from "@/features/auth/session-context";
import { useProject } from "@/features/projects/api";
import { useReleases } from "@/features/releases/api";
import { useSprints } from "@/features/sprints/api";
import { useActiveUsers } from "@/features/users/api";
import { Priority, WorkItemStatus, WorkItemResolution } from "@/lib/api/enums";
import type { WorkItem } from "@/lib/api/types";
import { formatHours, fromInputDate, isOverdue, toInputDate } from "@/lib/format";
import { DONE_STATUSES, isDoneLike } from "@/lib/ui/semantic";
import { cn, joinTags, parseTags } from "@/lib/utils";
import {
  checkTransition,
  useDeleteWorkItem,
  useUpdateWorkItem,
  useWorkItem,
  useWorkItems,
  useWorkItemWorkflow,
  workflowStatuses,
  type WorkItemPatch,
} from "../api";
import { ancestorChain, validParents } from "../hierarchy";
import { useTransitionGuard } from "../transition";
import { CommentsSection } from "./comments";
import { InlineInput, InlineRichText, InlineSelect } from "./inline-fields";
import { AttachmentsSection, ChildItems, DependenciesSection, HistorySection } from "./related";

interface Props {
  itemId: string;
  mode: "panel" | "page";
  onClose?: () => void;
  onOpen: (id: string) => void;
}

export function WorkItemDetail({ itemId, mode, onClose, onOpen }: Props) {
  const { data: item, isLoading, error, refetch } = useWorkItem(itemId);

  if (error) {
    return (
      <div className="p-6">
        {onClose && <CloseButton onClose={onClose} />}
        <ErrorState error={error} onRetry={() => refetch()} />
      </div>
    );
  }
  if (isLoading || !item) return <DetailSkeleton />;
  return <DetailBody item={item} mode={mode} onClose={onClose} onOpen={onOpen} />;
}

function DetailBody({ item, mode, onClose, onOpen }: { item: WorkItem } & Omit<Props, "itemId">) {
  const { data: project } = useProject(item.projectId);
  const { data: projectItems = [] } = useWorkItems(item.projectId);
  const { data: sprints = [] } = useSprints(item.projectId);
  const { data: releases = [] } = useReleases(item.projectId);
  const { data: users } = useActiveUsers();
  const update = useUpdateWorkItem();
  const remove = useDeleteWorkItem();
  const session = useSession();
  const canEdit = useCan("workitem.edit");
  const canAssign = useCan("workitem.assign");
  const canDelete = useCan("workitem.delete");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [logOpen, setLogOpen] = useState(false);

  const byId = useMemo(() => new Map(projectItems.map((w) => [w.id, w])), [projectItems]);
  const chain = ancestorChain(item, byId);
  const parents = validParents(projectItems, item.itemType, item.id);

  const save = (patch: WorkItemPatch, display?: Partial<WorkItem>) => update.mutate({ item, patch, display });

  const copyLink = async () => {
    await navigator.clipboard.writeText(`${window.location.origin}/items/${item.id}`);
    toast.success("Link copied");
  };

  const remaining = Math.max(0, item.estimatedHours - item.actualHours);
  const logged = item.estimatedHours > 0 ? (item.actualHours / item.estimatedHours) * 100 : item.actualHours > 0 ? 100 : 0;

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="flex items-center gap-2 border-b border-line px-5 py-2.5">
        <nav aria-label="Hierarchy" className="flex min-w-0 flex-1 items-center gap-1 text-[13px] text-slate-500">
          <Link href={`/projects/${item.projectId}/board`} className="truncate hover:underline">
            {project?.name ?? "Project"}
          </Link>
          {chain.map((a) => (
            <span key={a.id} className="flex min-w-0 items-center gap-1">
              <span aria-hidden>/</span>
              <button type="button" onClick={() => onOpen(a.id)} className="flex items-center gap-1 truncate hover:underline">
                <TypeIcon type={a.itemType} />
                {a.taskCode}
              </button>
            </span>
          ))}
          <span aria-hidden>/</span>
          <span className="flex items-center gap-1 font-medium text-slate-700">
            <TypeIcon type={item.itemType} />
            {item.taskCode}
          </span>
        </nav>
        {mode === "panel" && (
          <Button asChild size="icon-sm" variant="ghost" aria-label="Open full page">
            <Link href={`/items/${item.id}`}>
              <ExternalLink />
            </Link>
          </Button>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="icon-sm" variant="ghost" aria-label="More actions">
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={copyLink}>
              <Copy /> Copy link
            </DropdownMenuItem>
            {canDelete && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem danger onSelect={() => setConfirmDelete(true)}>
                  <Trash2 /> Delete
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
        {onClose && <CloseButton onClose={onClose} />}
      </div>

      <div className={cn("min-h-0 flex-1 overflow-y-auto", mode === "page" && "lg:overflow-visible")}>
        <div className={cn("grid gap-6 px-5 py-4", mode === "page" ? "lg:grid-cols-[1fr_320px]" : "xl:grid-cols-[1fr_280px]")}>
          {/* Main column */}
          <div className="flex min-w-0 flex-col gap-4">
            <div>
              <InlineInput
                label="Summary"
                value={item.title}
                disabled={!canEdit}
                validate={(v) => (v ? (v.length > 200 ? "Keep it under 200 characters" : null) : "Summary can't be empty")}
                onCommit={(title) => save({ title })}
                className="-ml-2 text-xl font-semibold"
              />
            </div>
            <section>
              <h3 className="mb-1 text-[13px] font-semibold text-slate-800">Description</h3>
              <div className="-ml-2">
                <InlineRichText
                  label="Description"
                  value={item.description ?? ""}
                  placeholder={canEdit ? "Add a description…" : "No description."}
                  disabled={!canEdit}
                  saving={update.isPending}
                  onSave={(description) => update.mutateAsync({ item, patch: { description: description || null } })}
                />
              </div>
            </section>
            <ChildItems item={item} projectItems={projectItems} onOpen={onOpen} />
            <DependenciesSection item={item} projectItems={projectItems} onOpen={onOpen} />
            <AttachmentsSection item={item} />
            <section>
              <Tabs defaultValue="comments">
                <TabsList>
                  <TabsTrigger value="comments">Comments</TabsTrigger>
                  <TabsTrigger value="history">History</TabsTrigger>
                </TabsList>
                <TabsContent value="comments" className="pt-4">
                  <CommentsSection workItemId={item.id} />
                </TabsContent>
                <TabsContent value="history" className="pt-4">
                  <HistorySection workItemId={item.id} />
                </TabsContent>
              </Tabs>
            </section>
          </div>

          {/* Side column */}
          <aside className="flex flex-col gap-4">
            <StatusControl item={item} disabled={!canEdit} />

            <div className="rounded-md border border-line">
              <p className="border-b border-line px-3 py-2 text-[13px] font-semibold text-slate-800">Details</p>
              <dl className="px-1 py-0.5">
                <SideRow label="Assignee">
                  <div className="flex items-center gap-1">
                  <div className="min-w-0 flex-1">
                  <InlineSelect
                    label="Assignee"
                    value={item.assigneeId ?? ""}
                    placeholder="Unassigned"
                    disabled={!canAssign && !canEdit}
                    options={users.map((u) => ({ value: u.id, label: u.fullName, icon: <UserAvatar name={u.fullName} id={u.id} size="xs" />, keywords: [u.userName, u.email] }))}
                    onChange={(v) =>
                      save({ assigneeId: v || null }, { assigneeName: users.find((u) => u.id === v)?.fullName ?? null })
                    }
                  />
                  </div>
                  {canEdit && item.assigneeId !== session.id && (
                    <button
                      type="button"
                      onClick={() => save({ assigneeId: session.id }, { assigneeName: session.fullName })}
                      className="shrink-0 whitespace-nowrap rounded px-1.5 py-0.5 text-xs text-brand-blue hover:bg-brand-50 hover:underline"
                    >
                      Assign to me
                    </button>
                  )}
                  </div>
                </SideRow>
                {isDoneLike(item) && (
                  <SideRow label="Resolution">
                    <InlineSelect
                      label="Resolution"
                      value={item.resolution ?? "Done"}
                      disabled={!canEdit}
                      options={WorkItemResolution.options}
                      onChange={(v) => save({ resolution: v || "Done" })}
                    />
                  </SideRow>
                )}
                <SideRow label="Priority">
                  <InlineSelect
                    label="Priority"
                    value={item.priority}
                    disabled={!canEdit}
                    options={Priority.options.map((o) => ({ ...o, icon: <PriorityIcon priority={o.value} /> }))}
                    onChange={(v) => save({ priority: v as WorkItem["priority"] })}
                  />
                </SideRow>
                {parents.length > 0 || item.parentId ? (
                  <SideRow label="Parent">
                    <InlineSelect
                      label="Parent"
                      value={item.parentId ?? ""}
                      placeholder="None"
                      disabled={!canEdit}
                      options={parents.map((p) => ({ value: p.id, label: p.title, description: p.taskCode, icon: <TypeIcon type={p.itemType} />, keywords: [p.taskCode] }))}
                      onChange={(v) => save({ parentId: v || null })}
                    />
                  </SideRow>
                ) : null}
                <SideRow label="Sprint">
                  <InlineSelect
                    label="Sprint"
                    value={item.sprintId ?? ""}
                    placeholder="Backlog"
                    disabled={!canEdit}
                    options={sprints
                      .filter((s) => s.status !== "Completed" || s.id === item.sprintId)
                      .map((s) => ({ value: s.id, label: s.name }))}
                    onChange={(v) => save({ sprintId: v || null })}
                  />
                </SideRow>
                <SideRow label="Release">
                  <InlineSelect
                    label="Release"
                    value={item.releaseId ?? ""}
                    placeholder="None"
                    disabled={!canEdit}
                    options={releases.map((r) => ({ value: r.id, label: r.version }))}
                    onChange={(v) => save({ releaseId: v || null })}
                  />
                </SideRow>
                <SideRow label="Story points">
                  <InlineInput
                    label="Story points"
                    type="number"
                    value={item.storyPoints?.toString() ?? ""}
                    disabled={!canEdit}
                    validate={(v) => (v === "" || /^\d{1,3}$/.test(v) ? null : "Whole number")}
                    onCommit={(v) => save({ storyPoints: v === "" ? null : Number(v) })}
                  />
                </SideRow>
                <SideRow label="Start date">
                  <InlineInput
                    label="Start date"
                    type="date"
                    value={toInputDate(item.startDate)}
                    disabled={!canEdit}
                    onCommit={(v) => save({ startDate: fromInputDate(v) })}
                  />
                </SideRow>
                <SideRow label="Due date">
                  <div className="flex items-center">
                    <InlineInput
                      label="Due date"
                      type="date"
                      value={toInputDate(item.dueDate)}
                      disabled={!canEdit}
                      onCommit={(v) => {
                        if (v && item.startDate && v < toInputDate(item.startDate)) {
                          toast.error("Due date can't be before the start date.");
                          return;
                        }
                        save({ dueDate: fromInputDate(v) });
                      }}
                      className={cn(isOverdue(item.dueDate) && !DONE_STATUSES.has(item.status) && "text-red-700")}
                    />
                  </div>
                </SideRow>
                <SideRow label="Labels">
                  <InlineInput
                    label="Labels"
                    value={parseTags(item.tags).join(", ")}
                    disabled={!canEdit}
                    onCommit={(v) => save({ tags: joinTags(parseTags(v)) })}
                    display={
                      <span className="flex flex-wrap gap-1">
                        {parseTags(item.tags).map((t) => (
                          <span key={t} className="rounded bg-slate-100 px-1.5 text-xs leading-5 text-slate-700">
                            {t}
                          </span>
                        ))}
                      </span>
                    }
                  />
                </SideRow>
              </dl>
            </div>

            {/* TSK-01 estimates / TSK-04 effort */}
            <div className="rounded-md border border-line">
              <div className="flex items-center justify-between border-b border-line px-3 py-2">
                <p className="text-[13px] font-semibold text-slate-800">Time tracking</p>
                {canEdit && (
                  <Button size="sm" variant="ghost" onClick={() => setLogOpen(true)}>
                    <Clock aria-hidden /> Log time
                  </Button>
                )}
              </div>
              <div className="px-3 py-2.5">
                <ProgressBar
                  value={logged}
                  tone={item.actualHours > item.estimatedHours && item.estimatedHours > 0 ? "amber" : "blue"}
                  label="Time logged against estimate"
                />
                <div className="mt-1.5 flex justify-between text-xs text-slate-600">
                  <span>{formatHours(item.actualHours)} logged</span>
                  <span>{item.estimatedHours > 0 ? `${formatHours(remaining)} remaining` : "No estimate"}</span>
                </div>
                <dl className="mt-2">
                  <SideRow label="Original estimate">
                    <InlineInput
                      label="Original estimate in hours"
                      type="number"
                      value={item.estimatedHours ? item.estimatedHours.toString() : ""}
                      placeholder="0h"
                      disabled={!canEdit}
                      validate={(v) => (v === "" || /^\d{1,4}(\.\d{1,2})?$/.test(v) ? null : "Hours, e.g. 6 or 2.5")}
                      onCommit={(v) => save({ estimatedHours: v === "" ? 0 : Number(v) })}
                      display={formatHours(item.estimatedHours)}
                    />
                  </SideRow>
                </dl>
              </div>
            </div>
          </aside>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Delete ${item.taskCode}?`}
        description="This permanently removes the work item. Child items keep existing but lose their parent link."
        onConfirm={async () => {
          await remove.mutateAsync(item);
          toast.success(`${item.taskCode} deleted`);
          onClose?.();
        }}
      />
      {logOpen && <LogTimeDialog item={item} onClose={() => setLogOpen(false)} />}
    </div>
  );
}

function SideRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[88px_1fr] items-center gap-1 px-2">
      <dt className="text-[13px] text-slate-500">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}

function CloseButton({ onClose }: { onClose: () => void }) {
  return (
    <Button size="icon-sm" variant="ghost" onClick={onClose} aria-label="Close">
      <X />
    </Button>
  );
}

/** Status dropdown limited to the configured workflow (TSK-06/07). */
function StatusControl({ item, disabled }: { item: WorkItem; disabled: boolean }) {
  const { workflow } = useWorkItemWorkflow();
  const { role } = useSession();
  const { attempt } = useTransitionGuard();
  const statuses = workflowStatuses(workflow).filter((s) => s !== item.status);
  const options = statuses.map((s) => ({ status: s, check: checkTransition(workflow, item.status, s, role) }));
  const allowed = options.filter((o) => o.check.allowed);
  const blocked = options.filter((o) => !o.check.allowed);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild disabled={disabled}>
        <button
          type="button"
          className="flex h-9 w-fit items-center gap-2 rounded-md border border-slate-300 bg-surface px-3 text-[13px] font-medium hover:bg-slate-50 disabled:cursor-default disabled:hover:bg-surface"
          aria-label={`Status: ${WorkItemStatus.label(item.status)}. Change status`}
        >
          <WorkItemStatusBadge status={item.status} />
          {!disabled && <ChevronDown className="size-4 text-slate-500" aria-hidden />}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-72">
        {allowed.length > 0 && <DropdownMenuLabel>Move to</DropdownMenuLabel>}
        {allowed.map((o) => (
          <DropdownMenuItem key={o.status} onSelect={() => void attempt(item, o.status)}>
            <WorkItemStatusBadge status={o.status} />
            {o.check.requiresApproval && <span className="ml-auto text-xs text-slate-500">Needs approval</span>}
          </DropdownMenuItem>
        ))}
        {allowed.length === 0 && (
          <p className="px-2 py-2 text-[13px] text-slate-500">No moves available from {WorkItemStatus.label(item.status)}.</p>
        )}
        {blocked.length > 0 && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel>Not available</DropdownMenuLabel>
            {blocked.map((o) => (
              <DropdownMenuItem key={o.status} disabled title={o.check.reason}>
                <WorkItemStatusBadge status={o.status} />
                <span className="ml-auto max-w-36 truncate text-[11px] text-slate-500">
                  {o.check.reason?.startsWith("Only") ? "Restricted role" : "Not in workflow"}
                </span>
              </DropdownMenuItem>
            ))}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * TSK-04. The backend stores a single Actual Hours total (no per-entry log, BRD Q6), so logging time
 * adds to that total.
 */
function LogTimeDialog({ item, onClose }: { item: WorkItem; onClose: () => void }) {
  const update = useUpdateWorkItem();
  const [hours, setHours] = useState("");
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    const n = Number(hours);
    if (!hours || Number.isNaN(n) || n <= 0 || n > 24 * 7) {
      setError("Enter the hours you spent, e.g. 1.5");
      return;
    }
    const actualHours = Math.round((item.actualHours + n) * 100) / 100;
    try {
      await update.mutateAsync({ item, patch: { actualHours } });
      toast.success(`Logged ${formatHours(n)} on ${item.taskCode}`);
      onClose();
    } catch {
      // Already reported by the mutation cache (toast); stay open so nothing is lost.
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        size="sm"
        title="Log time"
        description={`${item.taskCode}: ${formatHours(item.actualHours)} logged so far`}
        footer={
          <>
            <Button onClick={onClose}>Cancel</Button>
            <Button variant="primary" onClick={submit} loading={update.isPending}>
              <Check aria-hidden /> Save
            </Button>
          </>
        }
      >
        <Field label="Time spent (hours)" htmlFor="log-hours" required error={error ?? undefined}>
          <Input
            id="log-hours"
            autoFocus
            inputMode="decimal"
            value={hours}
            onChange={(e) => {
              setHours(e.target.value);
              setError(null);
            }}
            onKeyDown={(e) => e.key === "Enter" && void submit()}
            aria-invalid={error ? true : undefined}
          />
        </Field>
        <p className="mt-3 text-xs text-slate-500">
          Added to the item&apos;s total. Individual time entries aren&apos;t stored by the server yet.
        </p>
      </DialogContent>
    </Dialog>
  );
}

function DetailSkeleton() {
  return (
    <div className="p-5" aria-busy aria-label="Loading work item">
      <Skeleton className="mb-4 h-4 w-48" />
      <Skeleton className="mb-6 h-7 w-3/4" />
      <div className="grid gap-6 xl:grid-cols-[1fr_280px]">
        <div className="flex flex-col gap-3">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-12 w-full" />
        </div>
        <div className="flex flex-col gap-2">
          <Skeleton className="h-9 w-28" />
          <Skeleton className="h-64 w-full" />
        </div>
      </div>
    </div>
  );
}
