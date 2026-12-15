"use client";

import { Archive, MoreHorizontal, Pencil, Plus, Search, Trash2, UserPlus } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { PriorityLabel, StatusBadge, UserAvatar } from "@/components/shared/indicators";
import { ConfirmDialog, PageHeader } from "@/components/shared/page";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/shared/states";
import { ProjectGlyph } from "@/components/shell/sidebar";
import { Button } from "@/components/ui/button";
import { Checkbox, Input, Select } from "@/components/ui/form-controls";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/overlays";
import { Badge } from "@/components/ui/misc";
import { useCan, useSession } from "@/features/auth/session-context";
import { Icons } from "@/lib/ui/icons";
import { ProjectStatus, ProjectType } from "@/lib/api/enums";
import type { Project } from "@/lib/api/types";
import { formatDate, isOverdue } from "@/lib/format";
import { useArchiveProject, useDeleteProject, usePrefetchProject, useProjects } from "./api";
import { AllocateDialog } from "./allocate-dialog";
import { ProjectFormDialog } from "./project-form-dialog";

export function ProjectsView() {
  const prefetch = usePrefetchProject();
  const [showArchived, setShowArchived] = useState(false);
  const { data, isLoading, error, refetch } = useProjects(showArchived);
  const canCreate = useCan("project.create");
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Project | null>(null);
  const [archiving, setArchiving] = useState<Project | null>(null);
  const archive = useArchiveProject();
  const [deleting, setDeleting] = useState<Project | null>(null);
  const [allocating, setAllocating] = useState<Project | null>(null);
  const remove = useDeleteProject();
  const [q, setQ] = useState("");
  const [type, setType] = useState("");
  const [status, setStatus] = useState("");

  const rows = useMemo(() => {
    const query = q.trim().toLowerCase();
    return (data ?? []).filter(
      (p) =>
        (!query || p.name.toLowerCase().includes(query) || p.clientName.toLowerCase().includes(query)) &&
        (!type || p.projectType === type) &&
        (!status || p.status === status),
    );
  }, [data, q, type, status]);

  return (
    <div className="pb-10">
      <PageHeader
        title="Projects"
        actions={
          canCreate && (
            <Button variant="primary" onClick={() => setCreating(true)}>
              <Plus aria-hidden /> Create project
            </Button>
          )
        }
      />
      <div className="flex flex-wrap items-center gap-2 px-6 pb-3">
        <div className="relative w-64">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search projects or clients" className="pl-8" aria-label="Search projects" />
        </div>
        <div className="w-40">
          <Select value={type} onChange={(e) => setType(e.target.value)} aria-label="Filter by type">
            <option value="">All types</option>
            {ProjectType.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        </div>
        <div className="w-40">
          <Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
            <option value="">All statuses</option>
            {ProjectStatus.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        </div>
        <label className="ml-1 flex items-center gap-2 text-[13px] text-slate-700">
          <Checkbox checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />
          Show archived
        </label>
      </div>

      <div className="mx-6 overflow-x-auto rounded-card border border-line bg-surface">
        {error ? (
          <ErrorState error={error} onRetry={() => refetch()} />
        ) : isLoading ? (
          <TableSkeleton rows={6} cols={6} />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={Icons.folders}
            title={data?.length ? "No projects match these filters" : canCreate ? "No projects yet" : "You aren’t on any projects yet"}
            description={
              data?.length
                ? "Try clearing the search or filters."
                : canCreate
                  ? "Create the first project to start planning work."
                  : "Projects appear here once a project manager adds you to the team."
            }
            action={
              !data?.length && canCreate ? (
                <Button variant="primary" onClick={() => setCreating(true)}>
                  Create project
                </Button>
              ) : undefined
            }
          />
        ) : (
          <table className="w-full min-w-[900px] text-[13px]">
            <thead>
              <tr className="border-b border-line text-left text-xs font-semibold text-slate-500">
                <th className="px-4 py-2 font-semibold">Name</th>
                <th className="px-3 py-2 font-semibold">Client</th>
                <th className="px-3 py-2 font-semibold">Type</th>
                <th className="px-3 py-2 font-semibold">Project manager</th>
                <th className="px-3 py-2 font-semibold">Priority</th>
                <th className="px-3 py-2 font-semibold">Timeline</th>
                <th className="px-3 py-2 font-semibold">Status</th>
                <th className="w-10 px-2 py-2">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2">
                    <Link href={`/projects/${p.id}/board`} onMouseEnter={() => prefetch(p.id)} onFocus={() => prefetch(p.id)} className="flex items-center gap-2.5 font-medium text-slate-900 hover:text-brand-blue hover:underline">
                      <ProjectGlyph name={p.name} />
                      {p.name}
                    </Link>
                    {p.key && <span className="ml-[30px] block text-xs font-medium tabular-nums text-slate-500">{p.key}</span>}
                  </td>
                  <td className="px-3 py-2 text-slate-700">{p.clientName}</td>
                  <td className="px-3 py-2 text-slate-700">{ProjectType.label(p.projectType)}</td>
                  <td className="px-3 py-2">
                    <span className="flex items-center gap-2">
                      <UserAvatar name={p.projectManagerName} id={p.projectManagerId} size="xs" />
                      <span className="truncate text-slate-700">{p.projectManagerName ?? "—"}</span>
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    <PriorityLabel priority={p.priority} />
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 tabular-nums text-slate-700">
                    {formatDate(p.startDate)} – <span className={isOverdue(p.endDate) && !["Completed", "Archived"].includes(p.status) ? "font-medium text-red-700" : undefined}>{formatDate(p.endDate)}</span>
                  </td>
                  <td className="px-3 py-2">
                    <span className="flex items-center gap-1.5">
                      <StatusBadge status={p.isArchived ? "Archived" : p.status} />
                      {p.isOnHold && p.status !== "OnHold" && <Badge tone="amber">On hold</Badge>}
                    </span>
                  </td>
                  <td className="px-2 py-2">
                    <ProjectRowMenu
                      project={p}
                      onEdit={() => setEditing(p)}
                      onArchive={() => setArchiving(p)}
                      onDelete={() => setDeleting(p)}
                      onAllocate={() => setAllocating(p)}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {creating && <ProjectFormDialog onClose={() => setCreating(false)} />}
      {editing && <ProjectFormDialog project={editing} onClose={() => setEditing(null)} />}
      {allocating && <AllocateDialog project={allocating} onClose={() => setAllocating(null)} />}
      <ConfirmDialog
        open={!!archiving}
        onOpenChange={(o) => !o && setArchiving(null)}
        title={`Archive ${archiving?.name ?? "project"}?`}
        description="Archived projects are hidden from lists and dashboards. Their work items and documents are kept."
        confirmLabel="Archive"
        onConfirm={async () => {
          if (!archiving) return;
          await archive.mutateAsync(archiving.id);
          toast.success(`${archiving.name} archived`);
        }}
      />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.name ?? "project"}?`}
        description="This permanently deletes the project for everyone. To close a project but keep its history, archive it instead."
        confirmLabel="Delete project"
        onConfirm={async () => {
          if (!deleting) return;
          await remove.mutateAsync(deleting.id);
          toast.success(`${deleting.name} deleted`);
        }}
      />
    </div>
  );
}

function ProjectRowMenu({
  project,
  onEdit,
  onArchive,
  onDelete,
  onAllocate,
}: {
  project: Project;
  onEdit: () => void;
  onArchive: () => void;
  onDelete: () => void;
  onAllocate: () => void;
}) {
  const me = useSession();
  const canEdit = useCan("project.edit");
  const canArchive = useCan("project.archive");
  const canDelete = useCan("record.delete");
  // The API lets an Administrator or this project's manager assign people.
  const canAllocate = me.role === "Administrator" || (me.role === "ProjectManager" && project.projectManagerId === me.id);
  if (!canEdit && !canArchive && !canDelete && !canAllocate) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="icon-sm" variant="ghost" aria-label={`Actions for ${project.name}`}>
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {canEdit && (
          <DropdownMenuItem onSelect={onEdit}>
            <Pencil /> Edit details
          </DropdownMenuItem>
        )}
        {canAllocate && !project.isArchived && (
          <DropdownMenuItem onSelect={onAllocate}>
            <UserPlus /> Allocate resources
          </DropdownMenuItem>
        )}
        {canArchive && !project.isArchived && (
          <DropdownMenuItem danger onSelect={onArchive}>
            <Archive /> Archive
          </DropdownMenuItem>
        )}
        {canDelete && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem danger onSelect={onDelete}>
              <Trash2 /> Delete
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
