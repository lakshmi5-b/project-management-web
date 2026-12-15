"use client";

import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { MoreHorizontal, Plus } from "lucide-react";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { PriorityIcon, TypeIcon, UserAvatar, WorkItemStatusBadge } from "@/components/shared/indicators";
import { PageHeader } from "@/components/shared/page";
import { EmptyState, ErrorState } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/form-controls";
import { Skeleton } from "@/components/ui/misc";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/overlays";
import { useCan, useSession } from "@/features/auth/session-context";
import { useProject } from "@/features/projects/api";
import { currentSprint, sprintPhase, useSprints } from "@/features/sprints/api";
import {
  checkTransition,
  useWorkItems,
  useWorkItemWorkflow,
  workflowStatuses,
} from "@/features/work-items/api";
import { useCreateItem } from "@/features/work-items/create-item-dialog";
import { applyFilters, QuickFilters, useItemFilters } from "@/features/work-items/filters";
import { useItemPanel } from "@/features/work-items/item-panel";
import { useTransitionGuard } from "@/features/work-items/transition";
import { Icons } from "@/lib/ui/icons";
import { WorkItemStatus } from "@/lib/api/enums";
import type { Sprint, WorkItem } from "@/lib/api/types";
import { formatShortDate, daysUntil } from "@/lib/format";
import { useUrlState } from "@/lib/use-url-state";
import { DONE_STATUSES, isDoneLike, toneLane, toneSolid, toneWash, workItemStatusTone } from "@/lib/ui/semantic";
import { cn, parseTags } from "@/lib/utils";

/** Epics and features are containers; the board tracks the work underneath them. */
const BOARD_TYPES = new Set(["UserStory", "Bug", "Task", "SubTask"]);

type GroupBy = "none" | "assignee" | "epic";

export function BoardView() {
  const { projectId } = useParams<{ projectId: string }>();
  const { data: project } = useProject(projectId);
  const { data: items, isLoading, error, refetch } = useWorkItems(projectId);
  const { data: sprints } = useSprints(projectId);
  const { workflow, isLoading: wfLoading } = useWorkItemWorkflow();
  const session = useSession();
  const url = useUrlState();
  const { openCreate } = useCreateItem();
  const canCreate = useCan("workitem.create");
  const [filters, setFilters] = useItemFilters();

  const activeSprint = currentSprint(sprints);
  const sprintParam = url.get("sprint");
  const sprintId = sprintParam || activeSprint?.id || "all";
  const sprint = sprints?.find((s) => s.id === sprintId) ?? null;
  const groupBy = (url.get("group") || "none") as GroupBy;

  const statuses = workflowStatuses(workflow);
  const byId = useMemo(() => new Map((items ?? []).map((w) => [w.id, w])), [items]);

  const visible = useMemo(() => {
    const base = (items ?? []).filter(
      (w) => BOARD_TYPES.has(w.itemType) && (sprintId === "all" || w.sprintId === sprintId),
    );
    return applyFilters(base, filters, session.id);
  }, [items, sprintId, filters, session.id]);

  const lanes = useMemo(() => buildLanes(visible, groupBy, byId), [visible, groupBy, byId]);

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        crumbs={[{ label: "Projects", href: "/projects" }, { label: project?.name ?? "…" }]}
        title={sprint ? sprint.name : "Board"}
        actions={
          canCreate && (
            <Button variant="secondary" onClick={() => openCreate({ projectId, sprintId: sprint?.id ?? null })}>
              <Plus aria-hidden /> Create
            </Button>
          )
        }
      >
        {sprint && <SprintMeta sprint={sprint} />}
      </PageHeader>

      <div className="flex flex-wrap items-center gap-3 px-6 pb-3">
        <QuickFilters items={visible} filters={filters} onChange={setFilters}>
          <div className="w-48">
            <Select value={sprintId} onChange={(e) => url.set({ sprint: e.target.value })} aria-label="Sprint">
              <option value="all">All work (no sprint filter)</option>
              {(sprints ?? [])
                .filter((s) => sprintPhase(s) !== "closed" || s.id === sprintParam)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                    {sprintPhase(s) === "active" ? " (active)" : ""}
                  </option>
                ))}
            </Select>
          </div>
          <div className="w-40">
            <Select value={groupBy} onChange={(e) => url.set({ group: e.target.value === "none" ? null : e.target.value })} aria-label="Group by">
              <option value="none">Group: none</option>
              <option value="assignee">Group: assignee</option>
              <option value="epic">Group: epic</option>
            </Select>
          </div>
        </QuickFilters>
      </div>

      <div className="min-h-0 flex-1 overflow-auto px-6 pb-6">
        {error ? (
          <ErrorState error={error} onRetry={() => refetch()} />
        ) : isLoading || wfLoading ? (
          <BoardSkeleton />
        ) : (items ?? []).filter((w) => BOARD_TYPES.has(w.itemType)).length === 0 ? (
          <EmptyState
            icon={Icons.board}
            title="This board is empty"
            description="Create stories, tasks or bugs and they'll appear here by status."
            action={canCreate ? <Button variant="primary" onClick={() => openCreate({ projectId })}>Create work item</Button> : undefined}
          />
        ) : (
          <Board lanes={lanes} statuses={statuses} showLaneHeaders={groupBy !== "none"} />
        )}
      </div>
    </div>
  );
}

function SprintMeta({ sprint }: { sprint: Sprint }) {
  const left = daysUntil(sprint.endDate);
  return (
    <p className="mt-1 flex flex-wrap items-center gap-x-3 text-[13px] text-slate-500">
      <span>
        {formatShortDate(sprint.startDate)} – {formatShortDate(sprint.endDate)}
      </span>
      {left !== null && sprintPhase(sprint) === "active" && (
        <span className={left < 0 ? "text-red-700" : undefined}>
          {left < 0 ? `${-left} days over` : `${left} days left`}
        </span>
      )}
      {sprint.goal && <span className="truncate">Goal: {sprint.goal}</span>}
    </p>
  );
}

interface Lane {
  key: string;
  label: string;
  avatar?: { name: string | null; id: string | null };
  items: WorkItem[];
}

function buildLanes(items: WorkItem[], groupBy: GroupBy, byId: Map<string, WorkItem>): Lane[] {
  if (groupBy === "none") return [{ key: "all", label: "", items }];
  const map = new Map<string, Lane>();
  for (const w of items) {
    let key = "none";
    let label = groupBy === "assignee" ? "Unassigned" : "No epic";
    let avatar: Lane["avatar"];
    if (groupBy === "assignee" && w.assigneeId) {
      key = w.assigneeId;
      label = w.assigneeName ?? "Unknown";
      avatar = { name: label, id: key };
    }
    if (groupBy === "epic") {
      let cur: WorkItem | undefined = w;
      const seen = new Set<string>();
      while (cur && cur.itemType !== "Epic" && cur.parentId && !seen.has(cur.id)) {
        seen.add(cur.id);
        cur = byId.get(cur.parentId);
      }
      if (cur && cur.itemType === "Epic") {
        key = cur.id;
        label = `${cur.taskCode} ${cur.title}`;
      }
    }
    if (!map.has(key)) map.set(key, { key, label, avatar, items: [] });
    map.get(key)!.items.push(w);
  }
  return [...map.values()].sort((a, b) => (a.key === "none" ? 1 : b.key === "none" ? -1 : a.label.localeCompare(b.label)));
}

function Board({ lanes, statuses, showLaneHeaders }: { lanes: Lane[]; statuses: string[]; showLaneHeaders: boolean }) {
  const { attempt } = useTransitionGuard();
  const { workflow } = useWorkItemWorkflow();
  const { role } = useSession();
  const canEdit = useCan("workitem.edit");
  const [dragging, setDragging] = useState<WorkItem | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor),
  );

  const all = lanes.flatMap((l) => l.items);
  const counts = new Map<string, number>();
  for (const w of all) counts.set(w.status, (counts.get(w.status) ?? 0) + 1);

  const onDragStart = (e: DragStartEvent) => setDragging((e.active.data.current?.item as WorkItem) ?? null);
  const onDragEnd = async (e: DragEndEvent) => {
    setDragging(null);
    const item = e.active.data.current?.item as WorkItem | undefined;
    const to = e.over?.data.current?.status as string | undefined;
    if (!item || !to || to === item.status) return;
    const ok = await attempt(item, to);
    setAnnouncement(ok ? `Moved ${item.taskCode} to ${WorkItemStatus.label(to)}` : `${item.taskCode} was not moved`);
  };

  return (
    <DndContext sensors={sensors} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setDragging(null)}>
      <div className="sr-only" aria-live="assertive">
        {announcement}
      </div>
      <div className="inline-flex min-w-full flex-col">
        {/* Column headers: same well colour as the lanes below, so each column reads as one piece. */}
        <div className="sticky top-0 z-10 flex gap-2 bg-canvas">
          {statuses.map((s) => (
            <div
              key={s}
              className={cn(
                "w-[268px] shrink-0 rounded-t-card border-t-[3px] px-3 pb-1.5 pt-2",
                toneWash[workItemStatusTone[s] ?? "neutral"].bg,
                toneWash[workItemStatusTone[s] ?? "neutral"].edge,
              )}
            >
              <p className="flex items-center gap-2 text-[13px] font-semibold text-ink">
                <span className={cn("size-2 shrink-0 rounded-full", toneSolid[workItemStatusTone[s] ?? "neutral"])} aria-hidden />
                {WorkItemStatus.label(s)}
                <span className="ml-auto rounded-full bg-surface px-1.5 text-[12px] font-semibold tabular-nums text-slate-700 shadow-control">
                  {counts.get(s) ?? 0}
                </span>
              </p>
            </div>
          ))}
        </div>
        {lanes.map((lane, laneIndex) => (
          <div key={lane.key} className={cn("flex flex-col", laneIndex > 0 && "mt-3")}>
            {showLaneHeaders && (
              <div className="sticky left-0 flex w-fit items-center gap-2 py-2 text-[13px] font-semibold text-slate-800">
                {lane.avatar && <UserAvatar name={lane.avatar.name} id={lane.avatar.id} size="xs" />}
                {lane.label}
                <span className="font-normal text-slate-500">{lane.items.length} items</span>
              </div>
            )}
            <div className="flex gap-2">
              {statuses.map((s) => {
                const check = dragging ? checkTransition(workflow, dragging.status, s, role) : null;
                return (
                  <Column
                    key={s}
                    id={`${lane.key}:${s}`}
                    status={s}
                    items={lane.items.filter((w) => w.status === s)}
                    dropState={!dragging ? "idle" : dragging.status === s ? "origin" : check?.allowed ? "allowed" : "blocked"}
                    canDrag={canEdit}
                    statuses={statuses}
                    attached={laneIndex === 0 && !showLaneHeaders}
                  />
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <DragOverlay dropAnimation={null}>{dragging && <CardBody item={dragging} lifted />}</DragOverlay>
    </DndContext>
  );
}

function Column({
  id,
  status,
  items,
  dropState,
  canDrag,
  statuses,
  attached,
}: {
  id: string;
  status: string;
  items: WorkItem[];
  dropState: "idle" | "origin" | "allowed" | "blocked";
  canDrag: boolean;
  statuses: string[];
  /** Sits directly under its header (no lane label between), so only the bottom is rounded. */
  attached?: boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({ id, data: { status }, disabled: dropState === "blocked" });
  return (
    <div
      ref={setNodeRef}
      className={cn(
        "flex min-h-40 w-[268px] shrink-0 flex-col gap-2 p-2 transition-colors",
        toneLane[workItemStatusTone[status] ?? "neutral"],
        attached ? "rounded-b-card" : "rounded-card",
        dropState === "allowed" && "bg-brand-50 outline-1 outline-dashed outline-brand-200",
        dropState === "allowed" && isOver && "bg-brand-100 outline-brand-blue",
        dropState === "blocked" && "opacity-50",
      )}
      aria-label={`${WorkItemStatus.label(status)} column`}
    >
      {items.map((w) => (
        <DraggableCard key={w.id} item={w} canDrag={canDrag} statuses={statuses} />
      ))}
    </div>
  );
}

function DraggableCard({ item, canDrag, statuses }: { item: WorkItem; canDrag: boolean; statuses: string[] }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: item.id,
    data: { item },
    disabled: !canDrag,
  });
  const { open } = useItemPanel();
  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      role="button"
      tabIndex={0}
      aria-roledescription={canDrag ? "Draggable work item" : undefined}
      aria-label={`${item.taskCode} ${item.title}, ${WorkItemStatus.label(item.status)}`}
      onClick={() => open(item.id)}
      onKeyDown={(e) => {
        // Enter opens the item; Space is reserved by dnd-kit's keyboard sensor for picking up.
        if (e.key === "Enter") open(item.id);
        else listeners?.onKeyDown?.(e);
      }}
      className={cn("rounded-card outline-none focus-visible:ring-2 focus-visible:ring-brand-blue", isDragging && "opacity-30")}
    >
      <CardBody item={item} statuses={canDrag ? statuses : undefined} />
    </div>
  );
}

function CardBody({ item, lifted, statuses }: { item: WorkItem; lifted?: boolean; statuses?: string[] }) {
  const tags = parseTags(item.tags);
  const due = daysUntil(item.dueDate);
  const overdue = due !== null && due < 0 && !DONE_STATUSES.has(item.status);
  return (
    <div
      className={cn(
        "group cursor-pointer rounded-card border border-line bg-surface p-2.5 text-left shadow-control transition-[box-shadow,border-color] hover:border-brand-200 hover:shadow-popover",
        lifted && "rotate-1 cursor-grabbing shadow-popover",
      )}
    >
      <div className="flex items-start gap-2">
        <p className={cn("line-clamp-3 flex-1 text-[13px] leading-5 text-slate-900", isDoneLike(item) && "text-slate-500 line-through")}>
          {item.title}
        </p>
        {statuses && <MoveMenu item={item} statuses={statuses} />}
      </div>
      {tags.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {tags.slice(0, 2).map((t) => (
            <span key={t} className="rounded-full bg-violet-50 px-2 text-[11px] font-medium leading-5 text-violet-700 ring-1 ring-inset ring-violet-600/15">
              {t}
            </span>
          ))}
          {tags.length > 2 && <span className="text-[11px] leading-5 text-slate-500">+{tags.length - 2}</span>}
        </div>
      )}
      <div className="mt-2 flex items-center gap-2">
        <TypeIcon type={item.itemType} />
        <span className={cn("font-medium tabular-nums text-[11px] text-slate-500", isDoneLike(item) && "line-through")}>{item.taskCode}</span>
        {item.dueDate && (
          <span className={cn("text-[11px] tabular-nums", overdue ? "font-medium text-red-700" : "text-slate-500")}>
            {formatShortDate(item.dueDate)}
          </span>
        )}
        <span className="ml-auto flex items-center gap-1.5">
          {item.storyPoints !== null && (
            <span className="min-w-5 rounded-full bg-slate-200 px-1.5 text-center text-[11px] font-semibold leading-5 text-slate-700" title="Story points">
              {item.storyPoints}
            </span>
          )}
          <PriorityIcon priority={item.priority} />
          <UserAvatar name={item.assigneeName} id={item.assigneeId} size="sm" />
        </span>
      </div>
    </div>
  );
}

/** Keyboard / non-drag alternative for moving a card (WCAG 2.2: dragging movements). */
function MoveMenu({ item, statuses }: { item: WorkItem; statuses: string[] }) {
  const { attempt } = useTransitionGuard();
  const { workflow } = useWorkItemWorkflow();
  const { role } = useSession();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
          className="-mr-1 -mt-0.5 rounded p-0.5 text-slate-400 opacity-0 hover:bg-slate-200 hover:text-slate-700 focus:opacity-100 group-hover:opacity-100 data-[state=open]:opacity-100"
          aria-label={`Move ${item.taskCode}`}
        >
          <MoreHorizontal className="size-4" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
        <DropdownMenuLabel>Move to</DropdownMenuLabel>
        {statuses
          .filter((s) => s !== item.status)
          .map((s) => {
            const check = checkTransition(workflow, item.status, s, role);
            return (
              <DropdownMenuItem key={s} disabled={!check.allowed} title={check.reason} onSelect={() => void attempt(item, s)}>
                <WorkItemStatusBadge status={s} />
              </DropdownMenuItem>
            );
          })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function BoardSkeleton() {
  return (
    <div className="flex gap-2" aria-busy aria-label="Loading board">
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="w-[268px] shrink-0 rounded-card bg-lane p-2">
          <Skeleton className="mb-2 h-5 w-24 bg-slate-300/60" />
          {Array.from({ length: 3 - (i % 2) }).map((__, j) => (
            <Skeleton key={j} className="mb-1.5 h-20 w-full bg-surface" />
          ))}
        </div>
      ))}
    </div>
  );
}
