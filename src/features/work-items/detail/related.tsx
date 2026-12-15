"use client";

import { Download, Link2, Paperclip, Plus, Trash2, Upload, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { PriorityIcon, TypeIcon, UserAvatar, WorkItemStatusBadge } from "@/components/shared/indicators";
import { Button } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/form-controls";
import { Skeleton } from "@/components/ui/misc";
import { Popover, PopoverContent, PopoverTrigger, Tooltip } from "@/components/ui/overlays";
import { useCan } from "@/features/auth/session-context";
import { useUserMap } from "@/features/users/api";
import { toPlainText } from "@/lib/rich-text";
import { cn } from "@/lib/utils";
import { api } from "@/lib/api/client";
import { DependencyType, WorkItemType, type WorkItemTypeName } from "@/lib/api/enums";
import type { Dependency, WorkItem } from "@/lib/api/types";
import { formatDateTime, formatRelative } from "@/lib/format";
import { DONE_STATUSES } from "@/lib/ui/semantic";
import {
  useAddDependency,
  useAttachments,
  useCreateWorkItem,
  useDependencies,
  useEntityHistory,
  useRemoveDependency,
  useUploadAttachment,
} from "../api";
import { CHILD_TYPES } from "../hierarchy";
import { Meta } from "@/components/shared/page";

/* ------------------------------- Child items ------------------------------- */

export function ChildItems({
  item,
  projectItems,
  onOpen,
}: Readonly<{
  item: WorkItem;
  projectItems: WorkItem[];
  onOpen: (id: string) => void;
}>) {
  const children = projectItems.filter((w) => w.parentId === item.id);
  const allowed = CHILD_TYPES[item.itemType];
  const canCreate = useCan("workitem.create");
  const create = useCreateWorkItem();
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [type, setType] = useState<WorkItemTypeName>(allowed[0] ?? "Task");
  const summaryRef = useRef<HTMLInputElement>(null);
  // Focus the summary as the add row opens (instead of autoFocus, which Sonar S9379 flags).
  useEffect(() => {
    if (adding) summaryRef.current?.focus();
  }, [adding]);
  const done = children.filter((c) => DONE_STATUSES.has(c.status)).length;

  if (allowed.length === 0 && children.length === 0) return null;

  const submit = async () => {
    if (!title.trim()) return;
    try {
      await create.mutateAsync({
        projectId: item.projectId,
        title: title.trim(),
        itemType: type,
        priority: "Medium",
        parentId: item.id,
        sprintId: item.sprintId,
        releaseId: item.releaseId,
      });
      setTitle("");
    } catch {
      // Already reported by the mutation cache (toast); stay open so nothing is lost.
    }
  };

  return (
    <section>
      <div className={cn("flex min-h-7 items-center justify-between", (children.length > 0 || adding) && "mb-2")}>
        <h3 className="text-[13px] font-semibold text-slate-800">
          Child work items{" "}
          {children.length > 0 ? (
            <span className="font-normal text-slate-500">
              ({done} of {children.length} done)
            </span>
          ) : (
            !adding && <span className="ml-1 font-normal text-slate-400">None</span>
          )}
        </h3>
        {canCreate && allowed.length > 0 && !adding && (
          <Button size="sm" variant="ghost" onClick={() => setAdding(true)}>
            <Plus aria-hidden /> Add
          </Button>
        )}
      </div>
      {children.length > 0 && (
        <ul className="divide-y divide-slate-100 rounded-md border border-line">
          {children.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => onOpen(c.id)}
                className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left hover:bg-slate-50"
              >
                <TypeIcon type={c.itemType} />
                <span className="w-20 shrink-0 font-medium tabular-nums text-xs text-slate-500">{c.taskCode}</span>
                <span className="min-w-0 flex-1 truncate text-[13px]">{c.title}</span>
                <PriorityIcon priority={c.priority} />
                <UserAvatar name={c.assigneeName} id={c.assigneeId} size="xs" />
                <WorkItemStatusBadge status={c.status} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {adding && (
        <div className="mt-2 flex items-center gap-2">
          <Select
            aria-label="Child type"
            value={type}
            onChange={(e) => setType(e.target.value as WorkItemTypeName)}
            className="w-auto min-w-32"
          >
            {allowed.map((t) => (
              <option key={t} value={t}>
                {WorkItemType.label(t)}
              </option>
            ))}
          </Select>
          <input
            ref={summaryRef}
            aria-label="Child summary"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void submit();
              if (e.key === "Escape") setAdding(false);
            }}
            placeholder="What needs to be done?"
            className="h-8 flex-1 rounded-md border border-slate-300 px-2.5 text-[13px] outline-none focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/20"
          />
          <Button size="sm" variant="primary" onClick={submit} loading={create.isPending} disabled={!title.trim()}>
            Create
          </Button>
          <Button size="icon-sm" variant="ghost" onClick={() => setAdding(false)} aria-label="Cancel">
            <X />
          </Button>
        </div>
      )}
    </section>
  );
}

/* ------------------------------- Dependencies ------------------------------ */

function relationLabel(dep: Dependency, itemId: string): string {
  const outgoing = dep.sourceWorkItemId === itemId;
  switch (dep.dependencyType) {
    case "FinishToStart":
      return outgoing ? "Blocks (finish → start)" : "Blocked by (finish → start)";
    case "StartToStart":
      return outgoing ? "Starts before (start → start)" : "Starts after (start → start)";
    case "FinishToFinish":
      return outgoing ? "Finishes before (finish → finish)" : "Finishes after (finish → finish)";
    case "StartToFinish":
      return outgoing ? "Start enables finish of" : "Finish waits on start of";
    default:
      return DependencyType.label(dep.dependencyType);
  }
}

/** DEP-01..03. Displays relationships only; no auto-rescheduling (BRD Q22 is open). */
export function DependenciesSection({
  item,
  projectItems,
  onOpen,
}: Readonly<{
  item: WorkItem;
  projectItems: WorkItem[];
  onOpen: (id: string) => void;
}>) {
  const { data, isLoading } = useDependencies(item.id);
  const remove = useRemoveDependency();
  const canManage = useCan("dependency.manage");
  const canDelete = useCan("dependency.delete");
  const byId = useMemo(() => new Map(projectItems.map((w) => [w.id, w])), [projectItems]);

  const blockedByOpen = (data ?? []).some(
    (d) =>
      d.targetWorkItemId === item.id &&
      d.dependencyType === "FinishToStart" &&
      !DONE_STATUSES.has(byId.get(d.sourceWorkItemId)?.status ?? "Completed"),
  );

  return (
    <section>
      <div className={cn("flex min-h-7 items-center justify-between", (isLoading || !!data?.length || blockedByOpen) && "mb-2")}>
        <h3 className="text-[13px] font-semibold text-slate-800">
          Dependencies {!isLoading && !data?.length && <span className="ml-1 font-normal text-slate-400">None</span>}
        </h3>
        {canManage && <AddDependency item={item} projectItems={projectItems} existing={data ?? []} />}
      </div>
      {blockedByOpen && (
        <p className="mb-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-900">
          Blocked: a finish-to-start predecessor isn&apos;t done yet.
        </p>
      )}
      {isLoading && <Skeleton className="h-8 w-full" />}
      {!isLoading && data && data.length > 0 && (
        <ul className="divide-y divide-slate-100 rounded-md border border-line">
          {data.map((dep) => {
            const otherId = dep.sourceWorkItemId === item.id ? dep.targetWorkItemId : dep.sourceWorkItemId;
            const other = byId.get(otherId);
            return (
              <li key={dep.id} className="group flex items-center gap-2.5 px-3 py-1.5">
                <span className="w-48 shrink-0 text-xs text-slate-500">{relationLabel(dep, item.id)}</span>
                {other ? (
                  <button
                    type="button"
                    onClick={() => onOpen(other.id)}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left hover:underline"
                  >
                    <TypeIcon type={other.itemType} />
                    <span className="font-medium tabular-nums text-xs text-slate-500">{other.taskCode}</span>
                    <span className="truncate text-[13px]">{other.title}</span>
                  </button>
                ) : (
                  <Link href={`/items/${otherId}`} className="flex-1 truncate text-[13px] text-brand-blue hover:underline">
                    Item in another project
                  </Link>
                )}
                {other && <WorkItemStatusBadge status={other.status} />}
                {canDelete && (
                  <Tooltip content="Remove link">
                    <button
                      type="button"
                      onClick={() => remove.mutate(dep)}
                      className="rounded p-1 text-slate-400 opacity-0 hover:bg-slate-100 hover:text-red-600 focus:opacity-100 group-hover:opacity-100"
                      aria-label="Remove dependency"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </Tooltip>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function AddDependency({
  item,
  projectItems,
  existing,
}: Readonly<{
  item: WorkItem;
  projectItems: WorkItem[];
  existing: Dependency[];
}>) {
  const add = useAddDependency(item.id);
  const [open, setOpen] = useState(false);
  const [direction, setDirection] = useState<"blocks" | "blockedBy">("blockedBy");
  const [type, setType] = useState<keyof typeof DependencyType.def>("FinishToStart");
  const [target, setTarget] = useState("");
  const [filter, setFilter] = useState("");

  const linked = new Set(existing.flatMap((d) => [d.sourceWorkItemId, d.targetWorkItemId]));
  const candidates = projectItems
    .filter((w) => w.id !== item.id && !linked.has(w.id))
    .filter((w) => {
      const q = filter.trim().toLowerCase();
      return !q || w.title.toLowerCase().includes(q) || w.taskCode.toLowerCase().includes(q);
    })
    .slice(0, 50);

  const submit = async () => {
    if (!target) return;
    try {
      await add.mutateAsync({ targetWorkItemId: target, type, direction });
      toast.success("Dependency added");
      setOpen(false);
      setTarget("");
      setFilter("");
    } catch {
      // Already reported by the mutation cache (toast); stay open so nothing is lost.
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button size="sm" variant="ghost">
          <Link2 aria-hidden /> Link
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80">
        <div className="flex flex-col gap-3">
          <Field label="This item" htmlFor="dep-direction">
            <Select id="dep-direction" value={direction} onChange={(e) => setDirection(e.target.value as typeof direction)}>
              <option value="blockedBy">depends on (is the successor of)</option>
              <option value="blocks">is a predecessor of</option>
            </Select>
          </Field>
          <Field label="Dependency type" htmlFor="dep-type">
            <Select id="dep-type" value={type} onChange={(e) => setType(e.target.value as typeof type)}>
              {DependencyType.options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Work item" htmlFor="dep-filter">
            <input
              id="dep-filter"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Filter by key or summary"
              className="h-8 rounded-md border border-slate-300 px-2.5 text-[13px] outline-none focus:border-brand-blue"
            />
            <ul className="mt-1 max-h-44 overflow-y-auto rounded-md border border-line" role="listbox" aria-label="Work items">
              {candidates.length === 0 && <li className="px-2.5 py-2 text-xs text-slate-500">No matching items</li>}
              {candidates.map((w) => (
                <li key={w.id} role="option" aria-selected={target === w.id}>
                  <button
                    type="button"
                    onClick={() => setTarget(w.id)}
                    className={`flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-[13px] hover:bg-slate-50 ${target === w.id ? "bg-brand-50" : ""}`}
                  >
                    <TypeIcon type={w.itemType} />
                    <span className="font-medium tabular-nums text-xs text-slate-500">{w.taskCode}</span>
                    <span className="truncate">{w.title}</span>
                  </button>
                </li>
              ))}
            </ul>
          </Field>
          <div className="flex justify-end gap-2">
            <Button size="sm" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button size="sm" variant="primary" onClick={submit} disabled={!target} loading={add.isPending}>
              Link
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}

/* ------------------------------- Attachments ------------------------------- */

/** TSK-05 attachments. Stored by the backend as task-level documents (category Attachment). */
export function AttachmentsSection({ item }: Readonly<{ item: WorkItem }>) {
  const { data, isLoading } = useAttachments(item.id);
  const upload = useUploadAttachment(item);
  const canUpload = useCan("document.upload");
  const users = useUserMap();
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const send = async (files: FileList | null) => {
    if (!files?.length) return;
    for (const file of Array.from(files)) {
      if (file.size > 50 * 1024 * 1024) {
        toast.error(`${file.name} is larger than 50 MB.`);
        continue;
      }
      try {
        await upload.mutateAsync(file);
        toast.success(`${file.name} attached`);
      } catch {
        // Already reported by the mutation cache (toast); stay open so nothing is lost.
      }
    }
  };

  return (
    <section
      onDragOver={(e) => {
        if (!canUpload) return;
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        if (canUpload) void send(e.dataTransfer.files);
      }}
      className={dragging ? "rounded-md outline-2 outline-dashed outline-brand-blue" : undefined}
    >
      <div className={cn("flex min-h-7 items-center justify-between", (isLoading || !!data?.length) && "mb-2")}>
        <h3 className="text-[13px] font-semibold text-slate-800">
          Attachments{" "}
          {data?.length ? (
            <span className="font-normal text-slate-500">({data.length})</span>
          ) : (
            !isLoading && (
              <span className="ml-1 font-normal text-slate-400">{canUpload ? "None. Drop files here or use Attach." : "None"}</span>
            )
          )}
        </h3>
        {canUpload && (
          <>
            <Button size="sm" variant="ghost" onClick={() => input.current?.click()} loading={upload.isPending}>
              <Upload aria-hidden /> Attach
            </Button>
            <input
              ref={input}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => {
                void send(e.target.files);
                e.target.value = "";
              }}
            />
          </>
        )}
      </div>
      {isLoading && <Skeleton className="h-8 w-full" />}
      {!isLoading && data && data.length > 0 && (
        <ul className="divide-y divide-slate-100 rounded-md border border-line">
          {data.map((d) => {
            const latest = d.versions.at(-1);
            return (
              <li key={d.id} className="flex items-center gap-2.5 px-3 py-1.5">
                <Paperclip className="size-4 shrink-0 text-slate-400" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px]">{d.fileName}</span>
                  {latest && (
                    <span className="block text-xs text-slate-500">
                      <Meta>
                        <span>v{d.version}</span>
                        <span>{users.get(latest.uploadedById)?.fullName ?? "Unknown"}</span>
                        <span>{formatRelative(latest.createdAt)}</span>
                      </Meta>
                    </span>
                  )}
                </span>
                <a
                  href={api.url(`documents/${d.id}/download`)}
                  className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                  aria-label={`Download ${d.fileName}`}
                >
                  <Download className="size-4" />
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/* --------------------------------- History --------------------------------- */

export function HistorySection({ workItemId }: Readonly<{ workItemId: string }>) {
  const { data, isLoading } = useEntityHistory("WorkItem", workItemId);
  const users = useUserMap();
  if (isLoading) return <Skeleton className="h-16 w-full" />;
  return (
    <div>
      {!data?.length ? (
        <p className="text-[13px] text-slate-500">No recorded history yet.</p>
      ) : (
        <ol className="flex flex-col gap-3 border-l border-line pl-4">
          {data.map((h) => (
            <li key={h.id} className="text-[13px]">
              <span className="font-medium text-slate-900">
                {(h.userId && users.get(h.userId)?.fullName) || "System"}
              </span>{" "}
              <span className="text-slate-600">{h.action.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase()}</span>
              {h.details && <p className="truncate text-xs text-slate-500">{toPlainText(h.details)}</p>}
              <time className="block text-xs text-slate-400" dateTime={h.createdAt}>
                {formatDateTime(h.createdAt)}
              </time>
            </li>
          ))}
        </ol>
      )}
      <p className="mt-4 text-xs text-slate-400">
        The server currently records comments here; field and status changes aren&apos;t logged by the API yet.
      </p>
    </div>
  );
}
