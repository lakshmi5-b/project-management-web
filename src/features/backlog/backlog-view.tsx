"use client";

import {
  closestCenter,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ChevronDown, ChevronRight, Dices, GripVertical, MoreHorizontal, Plus, Trash2 } from "lucide-react";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { PriorityIcon, StatusBadge, TypeIcon, UserAvatar, WorkItemStatusBadge } from "@/components/shared/indicators";
import { ConfirmDialog, PageHeader, Meta } from "@/components/shared/page";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/form-controls";
import { ProgressBar } from "@/components/ui/misc";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Tooltip,
} from "@/components/ui/overlays";
import { useCan, useSession } from "@/features/auth/session-context";
import { useProject } from "@/features/projects/api";
import { SPRINT_PHASE_LABEL, sprintPhase, useAssignToSprint, useReorderBacklog, useSprints } from "@/features/sprints/api";
import { useCreateWorkItem, useUpdateWorkItem, useWorkItems } from "@/features/work-items/api";
import { InlineInput } from "@/features/work-items/detail/inline-fields";
import { applyFilters, QuickFilters, useItemFilters } from "@/features/work-items/filters";
import { useItemPanel } from "@/features/work-items/item-panel";
import { Icons } from "@/lib/ui/icons";
import { errorMessage } from "@/lib/api/client";
import { WorkItemType, type WorkItemTypeName } from "@/lib/api/enums";
import type { Sprint, WorkItem } from "@/lib/api/types";
import { formatHours, formatShortDate } from "@/lib/format";
import { useDeleteRecord } from "@/lib/api/use-delete";
import { qk } from "@/lib/query-keys";
import { DONE_STATUSES, isDoneLike } from "@/lib/ui/semantic";
import { cn } from "@/lib/utils";
import { PlanningPokerDialog } from "./planning-poker-dialog";
import { CreateSprintDialog } from "./sprint-dialog";

/** Epics/features are planned through the hierarchy; sub-tasks follow their parent. */
const BACKLOG_TYPES = new Set(["UserStory", "Bug", "Task"]);
const BACKLOG_KEY = "backlog";

export function BacklogView() {
  const { projectId } = useParams<{ projectId: string }>();
  const { data: project } = useProject(projectId);
  const { data: items, isLoading, error, refetch } = useWorkItems(projectId);
  const { data: sprints } = useSprints(projectId);
  const session = useSession();
  const canPlan = useCan("backlog.manage");
  const canSprint = useCan("sprint.manage");
  const canDelete = useCan("record.delete");
  const [deletingSprint, setDeletingSprint] = useState<Sprint | null>(null);
  const removeSprint = useDeleteRecord("sprints", qk.sprints(projectId), qk.workItems(projectId));
  const assign = useAssignToSprint(projectId);
  const reorder = useReorderBacklog(projectId);
  const [filters, setFilters] = useItemFilters();
  const [creatingSprint, setCreatingSprint] = useState(false);
  const [poker, setPoker] = useState<WorkItem | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");

  const openSprints = useMemo(
    () =>
      (sprints ?? [])
        .filter((s) => sprintPhase(s) !== "closed")
        .sort((a, b) => a.startDate.localeCompare(b.startDate)),
    [sprints],
  );
  const openSprintIds = new Set(openSprints.map((s) => s.id));

  // Items arrive ordered by BacklogOrder; keep that order everywhere.
  const planned = useMemo(() => (items ?? []).filter((w) => BACKLOG_TYPES.has(w.itemType)), [items]);
  const filtered = useMemo(() => applyFilters(planned, filters, session.id), [planned, filters, session.id]);
  const filtering = filtered.length !== planned.length;

  const sectionOf = (w: WorkItem) => (w.sprintId && openSprintIds.has(w.sprintId) ? w.sprintId : BACKLOG_KEY);
  const sections = [
    ...openSprints.map((s) => ({ key: s.id, sprint: s as Sprint | null })),
    { key: BACKLOG_KEY, sprint: null as Sprint | null },
  ].map((sec) => ({
    ...sec,
    // Finished work never sits in the backlog; unfinished items from completed sprints do (carry-forward).
    items: filtered.filter((w) => sectionOf(w) === sec.key && !(sec.key === BACKLOG_KEY && DONE_STATUSES.has(w.status))),
  }));

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  /** Moves `id` to a new rank and/or section, then saves both through the API. */
  const move = async (id: string, targetSection: string, beforeId: string | null) => {
    const all = (items ?? []).map((w) => w.id);
    const without = all.filter((x) => x !== id);
    let index = beforeId ? without.indexOf(beforeId) : -1;
    if (index < 0) {
      // Drop at the end of the section: after the section's last item, or at the very end.
      const sectionIds = planned.filter((w) => sectionOf(w) === targetSection && w.id !== id).map((w) => w.id);
      const last = sectionIds.at(-1);
      index = last ? without.indexOf(last) + 1 : without.length;
    }
    without.splice(index, 0, id);

    const item = (items ?? []).find((w) => w.id === id);
    if (!item) return false;
    const newSprint = targetSection === BACKLOG_KEY ? null : targetSection;
    const sectionName =
      targetSection === BACKLOG_KEY ? "Backlog" : (openSprints.find((s) => s.id === targetSection)?.name ?? "sprint");
    let assigned = false;
    try {
      if ((item.sprintId ?? null) !== newSprint && !(newSprint === null && item.sprintId && !openSprintIds.has(item.sprintId))) {
        await assign.mutateAsync({ workItemId: id, sprintId: newSprint });
        assigned = true;
      }
    } catch {
      // The mutation cache already showed the error.
      setAnnouncement(`${item.taskCode} was not moved`);
      return false;
    }
    try {
      if (without.join() !== all.join()) await reorder.mutateAsync(without);
    } catch (err) {
      // Reorder is silent in the cache so the message can say what did and didn't save.
      const message = assigned ? `Moved to ${sectionName}, order not saved` : `Order not saved: ${errorMessage(err)}`;
      toast.error(message);
      setAnnouncement(`${item.taskCode}: ${message}`);
      return false;
    }
    setAnnouncement(`Moved ${item.taskCode} to ${sectionName}`);
    return true;
  };

  const onDragStart = (e: DragStartEvent) => setDraggingId(String(e.active.id));
  const onDragEnd = async (e: DragEndEvent) => {
    setDraggingId(null);
    const id = String(e.active.id);
    const overId = e.over ? String(e.over.id) : null;
    if (!overId || overId === id) return;
    const overSection = e.over?.data.current?.section as string | undefined;
    const overIsContainer = e.over?.data.current?.container === true;
    if (!overSection) return;
    await move(id, overSection, overIsContainer ? null : overId);
  };

  const dragged = draggingId ? (items ?? []).find((w) => w.id === draggingId) : null;
  const dndEnabled = canPlan && !filtering;

  return (
    <div className="pb-10">
      <PageHeader
        crumbs={[{ label: "Projects", href: "/projects" }, { label: project?.name ?? "…" }]}
        title="Backlog"
        actions={
          canSprint && (
            <Button onClick={() => setCreatingSprint(true)}>
              <Plus aria-hidden /> Create sprint
            </Button>
          )
        }
      />
      <div className="px-6 pb-3">
        <QuickFilters items={planned} filters={filters} onChange={setFilters} />
        {filtering && canPlan && (
          <p className="mt-2 text-xs text-slate-500">Clear filters to drag items into a new order.</p>
        )}
      </div>

      <div className="flex flex-col gap-3 px-6">
        {error && <ErrorState error={error} onRetry={() => refetch()} />}
        {!error && isLoading && <TableSkeleton rows={8} cols={5} />}
        {!error && !isLoading && (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragStart={onDragStart} onDragEnd={onDragEnd}>
            <div className="sr-only" aria-live="assertive">
              {announcement}
            </div>
            {sections.map((sec) => (
              <Section
                key={sec.key}
                sectionKey={sec.key}
                sprint={sec.sprint}
                items={sec.items}
                projectId={projectId}
                dndEnabled={dndEnabled}
                otherSections={sections.filter((s) => s.key !== sec.key).map((s) => ({ key: s.key, label: s.sprint?.name ?? "Backlog" }))}
                onMove={(id, target, where) => {
                  const ids = sections.find((s) => s.key === target)?.items.map((w) => w.id) ?? [];
                  const label = target === BACKLOG_KEY ? "Backlog" : (sections.find((s) => s.key === target)?.sprint?.name ?? "sprint");
                  void move(id, target, where === "top" ? (ids.find((x) => x !== id) ?? null) : null).then((ok) => {
                    if (ok) toast.success(`Moved to ${label}`);
                  });
                }}
                onPoker={setPoker}
                canPlan={canPlan}
                onDeleteSprint={canDelete ? setDeletingSprint : undefined}
              />
            ))}
            <DragOverlay dropAnimation={null}>{dragged && <RowBody item={dragged} lifted />}</DragOverlay>
          </DndContext>
        )}
        {!isLoading && !error && planned.length === 0 && openSprints.length === 0 && (
          <EmptyState icon={Icons.stack} title="Your backlog is empty" description="Create stories, tasks and bugs, then plan them into sprints." />
        )}
      </div>

      {creatingSprint && <CreateSprintDialog projectId={projectId} onClose={() => setCreatingSprint(false)} />}
      {poker && <PlanningPokerDialog item={poker} onClose={() => setPoker(null)} />}
      <ConfirmDialog
        open={!!deletingSprint}
        onOpenChange={(o) => !o && setDeletingSprint(null)}
        title={`Delete ${deletingSprint?.name ?? "sprint"}?`}
        description="The sprint is removed. Its work items move back to the backlog; nothing else is deleted."
        confirmLabel="Delete sprint"
        onConfirm={async () => {
          if (!deletingSprint) return;
          await removeSprint.mutateAsync(deletingSprint.id);
          toast.success(`${deletingSprint.name} deleted`);
        }}
      />
    </div>
  );
}

function Section({
  sectionKey,
  sprint,
  items,
  projectId,
  dndEnabled,
  otherSections,
  onMove,
  onPoker,
  canPlan,
  onDeleteSprint,
}: Readonly<{
  sectionKey: string;
  sprint: Sprint | null;
  items: WorkItem[];
  projectId: string;
  dndEnabled: boolean;
  otherSections: { key: string; label: string }[];
  onMove: (id: string, target: string, where: "top" | "bottom") => void;
  onPoker: (w: WorkItem) => void;
  canPlan: boolean;
  /** Set only for roles the API lets delete sprints (Administrator, ProjectManager). */
  onDeleteSprint?: (s: Sprint) => void;
}>) {
  const [collapsed, setCollapsed] = useState(false);
  const { setNodeRef, isOver } = useDroppable({ id: `section:${sectionKey}`, data: { section: sectionKey, container: true } });
  const points = items.reduce((s, w) => s + (w.storyPoints ?? 0), 0);
  const donePoints = items.filter((w) => DONE_STATUSES.has(w.status)).reduce((s, w) => s + (w.storyPoints ?? 0), 0);
  const hours = items.reduce((s, w) => s + w.estimatedHours, 0);
  const over = sprint ? hours > sprint.capacityHours && sprint.capacityHours > 0 : false;

  return (
    <section className="rounded-card border border-line bg-surface">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          className="flex items-center gap-1.5 text-[13px] font-semibold text-slate-900"
          aria-expanded={!collapsed}
        >
          {collapsed ? <ChevronRight className="size-4 text-slate-500" /> : <ChevronDown className="size-4 text-slate-500" />}
          {sprint ? sprint.name : "Backlog"}
        </button>
        {sprint && (
          <>
            <StatusBadge status={sprintPhase(sprint) === "active" ? "Active" : "Planned"} label={SPRINT_PHASE_LABEL[sprintPhase(sprint)]} />
            <span className="text-xs text-slate-500">
              {formatShortDate(sprint.startDate)} – {formatShortDate(sprint.endDate)}
            </span>
          </>
        )}
        <Meta className="text-xs text-slate-500">
          <span>
            {items.length} item{items.length === 1 ? "" : "s"}
          </span>
          <span>{points} pts</span>
          {sprint && points > 0 && <span>{donePoints} done</span>}
        </Meta>
        {sprint && (
          <Tooltip content="Estimated hours of the items in this sprint against the team's capacity (SPR-03)">
            <span className={cn("ml-auto flex items-center gap-2 text-xs", over ? "font-medium text-red-700" : "text-slate-500")}>
              <span className="w-24">
                <ProgressBar value={sprint.capacityHours ? (hours / sprint.capacityHours) * 100 : 0} tone={over ? "red" : "blue"} label="Capacity used" />
              </span>
              {formatHours(hours)} / {formatHours(sprint.capacityHours)}
              {over && " over capacity"}
            </span>
          </Tooltip>
        )}
        {sprint && onDeleteSprint && (
          <Tooltip content="Delete sprint">
            <Button
              size="icon-sm"
              variant="ghost"
              className="text-slate-400 hover:text-red-600"
              aria-label={`Delete ${sprint.name}`}
              onClick={() => onDeleteSprint(sprint)}
            >
              <Trash2 />
            </Button>
          </Tooltip>
        )}
      </div>
      {sprint?.goal && !collapsed && <p className="-mt-1 px-9 pb-2 text-xs text-slate-500">Goal: {sprint.goal}</p>}

      {!collapsed && (
        <div ref={setNodeRef} className={cn("border-t border-slate-100", isOver && "bg-brand-50/50")}>
          <SortableContext items={items.map((w) => w.id)} strategy={verticalListSortingStrategy}>
            {items.length === 0 ? (
              <p className="px-4 py-4 text-center text-[13px] text-slate-500">
                {sprint ? "Plan this sprint by dragging items here from the backlog." : "Nothing in the backlog."}
              </p>
            ) : (
              <ul>
                {items.map((w) => (
                  <SortableRow
                    key={w.id}
                    item={w}
                    sectionKey={sectionKey}
                    dndEnabled={dndEnabled}
                    otherSections={otherSections}
                    onMove={onMove}
                    onPoker={onPoker}
                    canPlan={canPlan}
                  />
                ))}
              </ul>
            )}
          </SortableContext>
          <InlineCreate projectId={projectId} sprintId={sprint?.id ?? null} />
        </div>
      )}
    </section>
  );
}

function SortableRow({
  item,
  sectionKey,
  dndEnabled,
  otherSections,
  onMove,
  onPoker,
  canPlan,
}: Readonly<{
  item: WorkItem;
  sectionKey: string;
  dndEnabled: boolean;
  otherSections: { key: string; label: string }[];
  onMove: (id: string, target: string, where: "top" | "bottom") => void;
  onPoker: (w: WorkItem) => void;
  canPlan: boolean;
}>) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
    data: { section: sectionKey },
    disabled: !dndEnabled,
  });
  const style = { transform: CSS.Transform.toString(transform), transition };
  return (
    <li ref={setNodeRef} style={style} className={cn("border-b border-slate-100 last:border-b-0", isDragging && "opacity-40")}>
      <RowBody
        item={item}
        handle={
          dndEnabled ? (
            <button
              type="button"
              {...attributes}
              {...listeners}
              className="cursor-grab rounded p-0.5 text-slate-300 hover:bg-slate-100 hover:text-slate-600 active:cursor-grabbing"
              aria-label={`Reorder ${item.taskCode}`}
            >
              <GripVertical className="size-4" />
            </button>
          ) : (
            <span className="w-5" />
          )
        }
        menu={
          canPlan && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="icon-sm" variant="ghost" aria-label={`Actions for ${item.taskCode}`}>
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => onMove(item.id, sectionKey, "top")}>Move to top</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => onMove(item.id, sectionKey, "bottom")}>Move to bottom</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuLabel>Move to</DropdownMenuLabel>
                {otherSections.map((s) => (
                  <DropdownMenuItem key={s.key} onSelect={() => onMove(item.id, s.key, "bottom")}>
                    {s.label}
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => onPoker(item)} disabled={!item.sprintId}>
                  <Dices /> Planning poker
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )
        }
      />
    </li>
  );
}

function RowBody({
  item,
  handle,
  menu,
  lifted,
}: Readonly<{
  item: WorkItem;
  handle?: React.ReactNode;
  menu?: React.ReactNode;
  lifted?: boolean;
}>) {
  const { open } = useItemPanel();
  const update = useUpdateWorkItem();
  const canEdit = useCan("workitem.edit");
  return (
    <div className={cn("group flex h-10 items-center gap-2 bg-surface px-2 hover:bg-slate-50", lifted && "rounded-md shadow-popover")}>
      {handle}
      <TypeIcon type={item.itemType} />
      <button
        type="button"
        onClick={() => open(item.id)}
        className={cn("w-20 shrink-0 text-left font-medium tabular-nums text-xs text-slate-500 hover:underline", isDoneLike(item) && "line-through")}
      >
        {item.taskCode}
      </button>
      <button type="button" onClick={() => open(item.id)} className="min-w-0 flex-1 truncate text-left text-[13px] text-slate-900 hover:underline">
        {item.title}
      </button>
      <WorkItemStatusBadge status={item.status} className="hidden sm:inline-flex" />
      <span className="w-12 shrink-0">
        <InlineInput
          label={`Story points for ${item.taskCode}`}
          type="number"
          value={item.storyPoints?.toString() ?? ""}
          placeholder="–"
          disabled={!canEdit}
          validate={(v) => (v === "" || /^\d{1,3}$/.test(v) ? null : "Number")}
          onCommit={(v) => update.mutate({ item, patch: { storyPoints: v === "" ? null : Number(v) } })}
          className="h-7 text-center text-xs"
        />
      </span>
      <PriorityIcon priority={item.priority} />
      <UserAvatar name={item.assigneeName} id={item.assigneeId} size="sm" />
      <span className="w-8">{menu}</span>
    </div>
  );
}

function InlineCreate({ projectId, sprintId }: Readonly<{ projectId: string; sprintId: string | null }>) {
  const canCreate = useCan("workitem.create");
  const create = useCreateWorkItem();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [type, setType] = useState<WorkItemTypeName>("UserStory");
  const summaryRef = useRef<HTMLInputElement>(null);
  // Focus the summary as the row opens (instead of autoFocus, which Sonar S9379 flags).
  useEffect(() => {
    if (open) summaryRef.current?.focus();
  }, [open]);
  if (!canCreate) return null;

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex w-full items-center gap-1.5 px-3 py-2 text-[13px] text-slate-600 hover:bg-slate-50"
      >
        <Plus className="size-4" aria-hidden /> Create
      </button>
    );
  }

  const submit = async () => {
    if (!title.trim()) return;
    try {
      const item = await create.mutateAsync({ projectId, title: title.trim(), itemType: type, priority: "Medium", sprintId });
      toast.success(`${item.taskCode} created`);
      setTitle("");
    } catch {
      // Already reported by the mutation cache (toast); stay open so nothing is lost.
    }
  };

  return (
    <div className="flex items-center gap-2 border-t border-slate-100 px-2 py-1.5">
      <Select
        aria-label="Work type"
        value={type}
        onChange={(e) => setType(e.target.value as WorkItemTypeName)}
        className="w-auto min-w-32"
      >
        {(["UserStory", "Task", "Bug"] as const).map((t) => (
          <option key={t} value={t}>
            {WorkItemType.label(t)}
          </option>
        ))}
      </Select>
      <input
        ref={summaryRef}
        aria-label="Summary"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") void submit();
          if (e.key === "Escape") setOpen(false);
        }}
        placeholder="What needs to be done? Press Enter to create"
        className="h-8 flex-1 rounded-md border border-brand-blue px-2.5 text-[13px] outline-none ring-2 ring-brand-blue/20"
      />
      <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
        Cancel
      </Button>
    </div>
  );
}
