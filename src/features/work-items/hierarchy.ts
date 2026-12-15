import type { WorkItemTypeName } from "@/lib/api/enums";
import type { WorkItem } from "@/lib/api/types";

/**
 * WBS-01: Project → Epic → Feature → Story | Bug → Task → Sub-task.
 * The backend stores any parentId without validating levels, so the UI enforces the hierarchy.
 */
export const ALLOWED_PARENT_TYPES: Record<WorkItemTypeName, WorkItemTypeName[]> = {
  Epic: [],
  Feature: ["Epic"],
  UserStory: ["Feature"],
  Bug: ["Feature"],
  Task: ["UserStory", "Bug"],
  SubTask: ["Task"],
};

export const CHILD_TYPES: Record<WorkItemTypeName, WorkItemTypeName[]> = {
  Epic: ["Feature"],
  Feature: ["UserStory", "Bug"],
  UserStory: ["Task"],
  Bug: ["Task"],
  Task: ["SubTask"],
  SubTask: [],
};

/** A sub-task must have a parent task; every other level may stand alone. */
export function parentRequired(type: WorkItemTypeName): boolean {
  return type === "SubTask";
}

export function validParents(items: WorkItem[], type: WorkItemTypeName, excludeId?: string): WorkItem[] {
  const allowed = new Set<string>(ALLOWED_PARENT_TYPES[type]);
  return items.filter((w) => allowed.has(w.itemType) && w.id !== excludeId);
}

/** Ancestors from the root down to the item's parent: Epic › Feature › Story. */
export function ancestorChain(item: WorkItem, byId: Map<string, WorkItem>): WorkItem[] {
  const chain: WorkItem[] = [];
  const seen = new Set<string>([item.id]);
  let cur = item.parentId ? byId.get(item.parentId) : undefined;
  while (cur && !seen.has(cur.id)) {
    chain.unshift(cur);
    seen.add(cur.id);
    cur = cur.parentId ? byId.get(cur.parentId) : undefined;
  }
  return chain;
}
