"use client";

import { ChevronDown } from "lucide-react";
import { toast } from "sonner";
import { PriorityIcon, UserAvatar, WorkItemStatusBadge } from "@/components/shared/indicators";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/overlays";
import { useCan, useSession } from "@/features/auth/session-context";
import { sprintPhase, useAssignToSprint, useSprints } from "@/features/sprints/api";
import { useActiveUsers } from "@/features/users/api";
import { Priority, WorkItemStatus } from "@/lib/api/enums";
import type { WorkItem } from "@/lib/api/types";
import { checkTransition, useUpdateWorkItem, useWorkItemWorkflow, workflowStatuses } from "./api";

type Patch = Partial<Pick<WorkItem, "status" | "priority" | "assigneeId" | "assigneeName" | "sprintId">>;

/**
 * Bulk changes for selected work items: status (within workflow rules), assignee, sprint, priority.
 * Each change confirms with a toast that names what happened and offers Undo.
 */
export function WorkItemBulkActions({
  items,
  projectId,
  onDone,
}: {
  items: WorkItem[];
  projectId: string;
  onDone: () => void;
}) {
  const update = useUpdateWorkItem();
  const assignSprint = useAssignToSprint(projectId);
  const { workflow } = useWorkItemWorkflow();
  const { role } = useSession();
  const { data: users } = useActiveUsers();
  const { data: sprints } = useSprints(projectId);
  const canEdit = useCan("workitem.edit");
  const canAssign = useCan("workitem.assign");
  const canPlan = useCan("backlog.manage");
  const openSprints = (sprints ?? []).filter((s) => sprintPhase(s) !== "closed");
  const n = items.length;
  const noun = (k: number) => `${k} item${k === 1 ? "" : "s"}`;

  /** Applies a patch to each item, reports the result, and offers to put every item back. */
  const apply = async (label: string, targets: WorkItem[], patch: (w: WorkItem) => Patch, skipped = 0) => {
    const before = targets.map((w) => ({ item: w, prev: pick(w) }));
    const results = await Promise.allSettled(targets.map((w) => update.mutateAsync({ item: w, patch: toPatch(patch(w)), display: patch(w) })));
    const ok = results.filter((r) => r.status === "fulfilled").length;
    const failed = results.length - ok;
    onDone();
    const parts = [`${noun(ok)} ${label}`];
    if (skipped) parts.push(`${skipped} skipped by workflow rules`);
    if (failed) parts.push(`${failed} failed`);
    toast.success(parts.join(", "), {
      action:
        ok > 0
          ? {
              label: "Undo",
              onClick: async () => {
                const done = before.filter((_, i) => results[i].status === "fulfilled");
                await Promise.allSettled(
                  done.map(({ item, prev }) => update.mutateAsync({ item: { ...item, ...patch(item) }, patch: toPatch(prev), display: prev })),
                );
                toast(`Undone: ${noun(done.length)} restored`);
              },
            }
          : undefined,
    });
  };

  const setStatus = (to: string) => {
    const allowed = items.filter((w) => {
      const c = checkTransition(workflow, w.status, to, role);
      return c.allowed && !c.requiresApproval;
    });
    const skipped = n - allowed.length;
    if (allowed.length === 0) {
      toast.error(`None of the selected items can move to ${WorkItemStatus.label(to)} under the workflow rules.`);
      return;
    }
    void apply(`moved to ${WorkItemStatus.label(to)}`, allowed, () => ({ status: to as WorkItem["status"] }), skipped);
  };

  const setSprint = async (sprintId: string | null, name: string) => {
    const before = items.map((w) => ({ id: w.id, prev: w.sprintId ?? null }));
    const results = await Promise.allSettled(items.map((w) => assignSprint.mutateAsync({ workItemId: w.id, sprintId })));
    const ok = results.filter((r) => r.status === "fulfilled").length;
    onDone();
    toast.success(`${noun(ok)} moved to ${name}`, {
      action: {
        label: "Undo",
        onClick: async () => {
          await Promise.allSettled(before.map((b) => assignSprint.mutateAsync({ workItemId: b.id, sprintId: b.prev })));
          toast(`Undone: ${noun(before.length)} restored`);
        },
      },
    });
  };

  const statuses = workflowStatuses(workflow);

  return (
    <>
      {canEdit && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="sm">
              Status <ChevronDown aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuLabel>Move {noun(n)} to</DropdownMenuLabel>
            {statuses.map((s) => (
              <DropdownMenuItem key={s} onSelect={() => setStatus(s)}>
                <WorkItemStatusBadge status={s} />
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {canAssign && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="sm">
              Assignee <ChevronDown aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="max-h-80 overflow-y-auto">
            <DropdownMenuLabel>Assign {noun(n)} to</DropdownMenuLabel>
            <DropdownMenuItem onSelect={() => void apply("unassigned", items, () => ({ assigneeId: null, assigneeName: null }))}>
              <UserAvatar name={null} size="xs" /> Unassigned
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            {users.map((u) => (
              <DropdownMenuItem
                key={u.id}
                onSelect={() => void apply(`assigned to ${u.fullName}`, items, () => ({ assigneeId: u.id, assigneeName: u.fullName }))}
              >
                <UserAvatar name={u.fullName} id={u.id} size="xs" /> {u.fullName}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {canPlan && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="sm">
              Sprint <ChevronDown aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuLabel>Move {noun(n)} to</DropdownMenuLabel>
            <DropdownMenuItem onSelect={() => void setSprint(null, "the backlog")}>Backlog</DropdownMenuItem>
            {openSprints.length > 0 && <DropdownMenuSeparator />}
            {openSprints.map((s) => (
              <DropdownMenuItem key={s.id} onSelect={() => void setSprint(s.id, s.name)}>
                {s.name}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {canEdit && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="sm">
              Priority <ChevronDown aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuLabel>Set priority for {noun(n)}</DropdownMenuLabel>
            {[...Priority.names].reverse().map((p) => (
              <DropdownMenuItem key={p} onSelect={() => void apply(`set to ${Priority.label(p)} priority`, items, () => ({ priority: p as WorkItem["priority"] }))}>
                <PriorityIcon priority={p} /> {Priority.label(p)}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </>
  );
}

/** The API patch carries ids only; names are display fields for the optimistic update. */
function toPatch(p: Patch) {
  const rest = { ...p };
  delete rest.assigneeName;
  return rest;
}

function pick(w: WorkItem): Patch {
  return { status: w.status, priority: w.priority, assigneeId: w.assigneeId, assigneeName: w.assigneeName, sprintId: w.sprintId };
}
