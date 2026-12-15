"use client";

import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { api } from "@/lib/api/client";
import {
  DependencyType,
  DocumentCategory,
  Priority,
  statusCategory,
  WorkItemResolution,
  WorkItemStatus,
  WorkItemType,
  type WorkItemResolutionName,
} from "@/lib/api/enums";
import type {
  ActivityLog,
  Comment,
  Dependency,
  ProjectDocument,
  WorkItem,
  Workflow,
} from "@/lib/api/types";
import { qk } from "@/lib/query-keys";

/* ---------------------------------- Reads ---------------------------------- */

export function useWorkItems(projectId: string) {
  return useQuery({
    queryKey: qk.workItems(projectId),
    queryFn: ({ signal }) => api.get<WorkItem[]>(`workitems/project/${projectId}`, undefined, signal),
    enabled: !!projectId,
  });
}

export function useWorkItem(id: string | null) {
  const qc = useQueryClient();
  return useQuery<WorkItem>({
    queryKey: qk.workItem(id ?? ""),
    queryFn: ({ signal }) => api.get<WorkItem>(`workitems/${id}`, undefined, signal),
    enabled: !!id,
    // Show the row from an already-loaded project list immediately, then refresh.
    placeholderData: () => {
      if (!id) return undefined;
      for (const [, list] of qc.getQueriesData<WorkItem[]>({ queryKey: ["project"] })) {
        const hit = Array.isArray(list) ? list.find((w) => w.id === id) : undefined;
        if (hit) return hit;
      }
      return undefined;
    },
  });
}

/* --------------------------------- Create ---------------------------------- */

export interface CreateWorkItemValues {
  projectId: string;
  title: string;
  description?: string | null;
  itemType: keyof typeof WorkItemType.def;
  priority: keyof typeof Priority.def;
  parentId?: string | null;
  assigneeId?: string | null;
  reporterId?: string | null;
  sprintId?: string | null;
  releaseId?: string | null;
  startDate?: string | null;
  dueDate?: string | null;
  storyPoints?: number | null;
  estimatedHours?: number;
  tags?: string | null;
}

export function useCreateWorkItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: CreateWorkItemValues) =>
      api.post<WorkItem>("workitems", {
        ...v,
        itemType: WorkItemType.toNum(v.itemType),
        priority: Priority.toNum(v.priority),
        estimatedHours: v.estimatedHours ?? 0,
      }),
    onSuccess: (item) => {
      qc.setQueryData<WorkItem[]>(qk.workItems(item.projectId), (old) => (old ? [...old, item] : old));
      qc.invalidateQueries({ queryKey: qk.workItems(item.projectId) });
      qc.invalidateQueries({ queryKey: qk.sprints(item.projectId) });
      qc.invalidateQueries({ queryKey: qk.projectDashboard(item.projectId) });
    },
  });
}

/* --------------------------------- Update ---------------------------------- */

export type WorkItemPatch = Partial<
  Pick<
    WorkItem,
    | "title"
    | "description"
    | "status"
    | "resolution"
    | "priority"
    | "parentId"
    | "assigneeId"
    | "sprintId"
    | "releaseId"
    | "startDate"
    | "dueDate"
    | "storyPoints"
    | "estimatedHours"
    | "actualHours"
    | "tags"
  >
>;

/** The backend PUT replaces every field, so merge the patch into the current item first. */
function toUpdateRequest(item: WorkItem) {
  return {
    title: item.title,
    description: item.description,
    status: WorkItemStatus.toNum(item.status),
    // A resolution only applies to finished work; the API defaults it to Done and clears it elsewhere.
    resolution:
      statusCategory(item.status) === "Done" && item.resolution && item.resolution in WorkItemResolution.def
        ? WorkItemResolution.toNum(item.resolution as WorkItemResolutionName)
        : null,
    priority: Priority.toNum(item.priority),
    parentId: item.parentId,
    assigneeId: item.assigneeId,
    sprintId: item.sprintId,
    releaseId: item.releaseId,
    startDate: item.startDate,
    dueDate: item.dueDate,
    storyPoints: item.storyPoints,
    estimatedHours: item.estimatedHours,
    actualHours: item.actualHours,
    tags: item.tags,
  };
}

function patchCaches(qc: QueryClient, next: WorkItem) {
  qc.setQueryData<WorkItem>(qk.workItem(next.id), next);
  qc.setQueryData<WorkItem[]>(qk.workItems(next.projectId), (old) =>
    old?.map((w) => (w.id === next.id ? next : w)),
  );
}

interface UpdateArgs {
  item: WorkItem;
  patch: WorkItemPatch;
  /** Optional display-only fields to apply optimistically (e.g. assigneeName). */
  display?: Partial<WorkItem>;
}

/**
 * The newest copy of an item we hold: the single-item cache or the project list row, whichever was
 * written last, falling back to the caller's object. The PUT replaces every field, so building it
 * from a stale snapshot would undo other edits made since that snapshot was taken.
 */
export function freshestWorkItem(qc: QueryClient, item: WorkItem): WorkItem {
  const single = qc.getQueryData<WorkItem>(qk.workItem(item.id));
  const row = qc.getQueryData<WorkItem[]>(qk.workItems(item.projectId))?.find((w) => w.id === item.id);
  if (single && row) {
    const singleAt = qc.getQueryState(qk.workItem(item.id))?.dataUpdatedAt ?? 0;
    const listAt = qc.getQueryState(qk.workItems(item.projectId))?.dataUpdatedAt ?? 0;
    return singleAt >= listAt ? single : row;
  }
  return single ?? row ?? item;
}

const UPDATE_WORK_ITEM = ["workItem", "update"] as const;

export function useUpdateWorkItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: UPDATE_WORK_ITEM,
    mutationFn: ({ item, patch }: UpdateArgs) =>
      api.put<WorkItem>(`workitems/${item.id}`, toUpdateRequest({ ...freshestWorkItem(qc, item), ...patch })),
    onMutate: async ({ item, patch, display }) => {
      await qc.cancelQueries({ queryKey: qk.workItems(item.projectId) });
      await qc.cancelQueries({ queryKey: qk.workItem(item.id) });
      // Snapshot only this item, so a failure can't roll back other rows edited at the same time.
      const prevRow = qc.getQueryData<WorkItem[]>(qk.workItems(item.projectId))?.find((w) => w.id === item.id);
      const prevItem = qc.getQueryData<WorkItem>(qk.workItem(item.id));
      patchCaches(qc, { ...freshestWorkItem(qc, item), ...patch, ...display });
      return { prevRow, prevItem };
    },
    onError: (_err, { item }, ctx) => {
      if (ctx?.prevRow) {
        const prevRow = ctx.prevRow;
        qc.setQueryData<WorkItem[]>(qk.workItems(item.projectId), (old) => old?.map((w) => (w.id === item.id ? prevRow : w)));
      }
      if (ctx?.prevItem) qc.setQueryData(qk.workItem(item.id), ctx.prevItem);
    },
    onSuccess: (saved) => patchCaches(qc, saved),
    onSettled: (_d, _e, { item, patch }) => {
      // Refetch the list once the last concurrent edit settles (bulk edits run many at once), so a
      // refetch doesn't overwrite rows whose saves are still in flight.
      if (qc.isMutating({ mutationKey: UPDATE_WORK_ITEM }) <= 1) qc.invalidateQueries({ queryKey: qk.workItems(item.projectId) });
      qc.invalidateQueries({ queryKey: qk.history("WorkItem", item.id) });
      if ("status" in patch || "storyPoints" in patch || "sprintId" in patch) {
        qc.invalidateQueries({ queryKey: qk.projectDashboard(item.projectId) });
        qc.invalidateQueries({ queryKey: qk.sprints(item.projectId) });
      }
    },
  });
}

export function useDeleteWorkItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (item: WorkItem) => api.delete(`workitems/${item.id}`),
    onSuccess: (_d, item) => {
      qc.setQueryData<WorkItem[]>(qk.workItems(item.projectId), (old) => old?.filter((w) => w.id !== item.id));
      qc.removeQueries({ queryKey: qk.workItem(item.id) });
      qc.invalidateQueries({ queryKey: qk.workItems(item.projectId) });
      qc.invalidateQueries({ queryKey: qk.projectDashboard(item.projectId) });
    },
  });
}

/* -------------------------------- Workflow --------------------------------- */

export function useWorkflows() {
  return useQuery({
    queryKey: qk.workflows(),
    queryFn: ({ signal }) => api.get<Workflow[]>("workflows", undefined, signal),
    staleTime: 5 * 60_000,
  });
}

/** Mirrors WorkflowService.CanTransitionAsync on the backend: default active workflow for WorkItem. */
export function useWorkItemWorkflow() {
  const { data, ...rest } = useWorkflows();
  const workflow = useMemo(() => {
    const list = (data ?? []).filter((w) => w.entityType === "WorkItem" && w.isActive);
    return list.find((w) => w.isDefault) ?? list[0] ?? null;
  }, [data]);
  return { workflow, ...rest };
}

export interface TransitionCheck {
  allowed: boolean;
  requiresApproval: boolean;
  reason?: string;
}

export function checkTransition(
  workflow: Workflow | null,
  from: string,
  to: string,
  role: string,
): TransitionCheck {
  if (from === to) return { allowed: false, requiresApproval: false };
  if (!workflow) return { allowed: true, requiresApproval: false };
  const t = workflow.transitions.find(
    (x) => x.fromStatus.toLowerCase() === from.toLowerCase() && x.toStatus.toLowerCase() === to.toLowerCase(),
  );
  if (!t) {
    return {
      allowed: false,
      requiresApproval: false,
      reason: `The workflow doesn't allow ${WorkItemStatus.label(from)} → ${WorkItemStatus.label(to)}.`,
    };
  }
  if (t.allowedRole && t.allowedRole !== role && role !== "Administrator") {
    return {
      allowed: false,
      requiresApproval: t.requiresApproval,
      reason: `Only a ${t.allowedRole.replace(/([a-z])([A-Z])/g, "$1 $2")} can move items to ${WorkItemStatus.label(to)}.`,
    };
  }
  return { allowed: true, requiresApproval: t.requiresApproval };
}

/** Status columns in workflow order, falling back to the enum order. */
export function workflowStatuses(workflow: Workflow | null): string[] {
  // The conventions API lists the workflow's statuses in board order; older APIs only give transitions.
  if (workflow?.statuses?.length) return workflow.statuses.map((s) => s.name);
  const enumOrder = WorkItemStatus.names as readonly string[];
  if (!workflow || workflow.transitions.length === 0) return [...enumOrder];
  const seen = new Set<string>();
  for (const t of workflow.transitions) {
    seen.add(t.fromStatus);
    seen.add(t.toStatus);
  }
  return [...seen].sort((a, b) => enumOrder.indexOf(a) - enumOrder.indexOf(b));
}

/* --------------------------- Comments, deps, files ------------------------- */

export function useComments(workItemId: string) {
  return useQuery({
    queryKey: qk.comments(workItemId),
    queryFn: ({ signal }) => api.get<Comment[]>(`collaboration/workitems/${workItemId}/comments`, undefined, signal),
  });
}

export function useAddComment(workItemId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { commentText: string; mentionUserIds: string[] }) =>
      api.post<Comment>(`collaboration/workitems/${workItemId}/comments`, v),
    onSuccess: (c) => {
      qc.setQueryData<Comment[]>(qk.comments(workItemId), (old) => [...(old ?? []), c]);
      qc.invalidateQueries({ queryKey: qk.history("WorkItem", workItemId) });
    },
  });
}

export function useDependencies(workItemId: string) {
  return useQuery({
    queryKey: qk.dependencies(workItemId),
    queryFn: ({ signal }) => api.get<Dependency[]>(`dependencies/workitem/${workItemId}`, undefined, signal),
  });
}

export function useAddDependency(workItemId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { targetWorkItemId: string; type: keyof typeof DependencyType.def; direction: "blocks" | "blockedBy" }) =>
      api.post<Dependency>("dependencies", {
        sourceWorkItemId: v.direction === "blocks" ? workItemId : v.targetWorkItemId,
        targetWorkItemId: v.direction === "blocks" ? v.targetWorkItemId : workItemId,
        dependencyType: DependencyType.toNum(v.type),
      }),
    onSuccess: (dep) => {
      qc.invalidateQueries({ queryKey: qk.dependencies(dep.sourceWorkItemId) });
      qc.invalidateQueries({ queryKey: qk.dependencies(dep.targetWorkItemId) });
    },
  });
}

export function useRemoveDependency() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (dep: Dependency) => api.delete(`dependencies/${dep.id}`),
    onSuccess: (_d, dep) => {
      qc.invalidateQueries({ queryKey: qk.dependencies(dep.sourceWorkItemId) });
      qc.invalidateQueries({ queryKey: qk.dependencies(dep.targetWorkItemId) });
    },
  });
}

export function useAttachments(workItemId: string) {
  return useQuery({
    queryKey: qk.attachments(workItemId),
    queryFn: ({ signal }) => api.get<ProjectDocument[]>(`documents/workitem/${workItemId}`, undefined, signal),
  });
}

export function useUploadAttachment(item: WorkItem) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (file: File) => {
      const form = new FormData();
      form.set("projectId", item.projectId);
      form.set("workItemId", item.id);
      form.set("category", String(DocumentCategory.toNum("Attachment")));
      form.set("file", file);
      return api.upload<ProjectDocument>("documents/upload", form);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.attachments(item.id) });
      // The documents library lists attachments too.
      qc.invalidateQueries({ queryKey: ["documents"] });
    },
  });
}

export function useEntityHistory(entityType: string, entityId: string, take = 50) {
  return useQuery({
    queryKey: qk.history(entityType, entityId),
    queryFn: ({ signal }) =>
      api.get<ActivityLog[]>("search/audit", { entityType, entityId, take }, signal),
  });
}
