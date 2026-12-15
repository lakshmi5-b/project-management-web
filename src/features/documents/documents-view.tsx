"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { Download, FileText, History, Lock, MoreHorizontal, Trash2, Upload } from "lucide-react";
import { useParams } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { DataTable } from "@/components/data-table/data-table";
import { Lozenge } from "@/components/shared/indicators";
import { ConfirmDialog, PageHeader } from "@/components/shared/page";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import {
  Dialog,
  DialogContent,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/overlays";
import { Can, useCan, useSession } from "@/features/auth/session-context";
import { useDebouncedValue } from "@/features/search/api";
import { useProject, useProjects } from "@/features/projects/api";
import { useUserMap } from "@/features/users/api";
import { Icons } from "@/lib/ui/icons";
import { api } from "@/lib/api/client";
import { useDeleteRecord } from "@/lib/api/use-delete";
import { DocumentCategory } from "@/lib/api/enums";
import type { ProjectDocument, User } from "@/lib/api/types";
import { formatDateTime, formatRelative } from "@/lib/format";
import { useUrlState } from "@/lib/use-url-state";
import { cn } from "@/lib/utils";
import { formatBytes, MAX_UPLOAD_BYTES, useCheckInFile, useCheckOut, useDocuments, useUploadDocument, type DocCategoryName } from "./api";

const latest = (d: ProjectDocument) => [...d.versions].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];

/**
 * DOC-01..05 document library. Used for the global /documents page (projectId undefined, with a
 * project filter) and inside a project.
 */
export function DocumentsView({ projectId }: { projectId?: string }) {
  const url = useUrlState();
  const { data: project } = useProject(projectId ?? "");
  const { data: projects } = useProjects();
  const [q, setQ] = useState(url.get("q"));
  const debounced = useDebouncedValue(q, 300);
  const category = url.get("category");
  const projectFilter = projectId ?? url.get("project");
  const { data: docs, isLoading, error, refetch, isFetching } = useDocuments({ projectId: projectFilter, q: debounced, category });
  const users = useUserMap();
  const me = useSession();
  const canUpload = useCan("document.upload");
  const canCheckout = useCan("document.checkout");
  const checkOut = useCheckOut();
  const [uploading, setUploading] = useState(false);
  const [checkingIn, setCheckingIn] = useState<ProjectDocument | null>(null);
  const [history, setHistory] = useState<ProjectDocument | null>(null);
  const canDelete = useCan("record.delete");
  const [deleting, setDeleting] = useState<ProjectDocument | null>(null);
  const remove = useDeleteRecord("documents", ["documents"]);
  const projectName = useMemo(() => new Map((projects ?? []).map((p) => [p.id, p.name])), [projects]);
  const columns = useDocumentColumns({
    users,
    meId: me.id,
    // Inside a project the project column would repeat the page title.
    projectName: projectId ? null : projectName,
    canCheckout,
    checkOut: checkOut.mutate,
    onHistory: setHistory,
    onCheckIn: setCheckingIn,
    onDelete: canDelete ? setDeleting : undefined,
  });

  return (
    <div className="pb-10">
      <PageHeader
        crumbs={projectId ? [{ label: "Projects", href: "/projects" }, { label: project?.name ?? "…" }] : undefined}
        title="Documents"
        actions={
          <Can cap="document.upload">
            <Button variant="primary" onClick={() => setUploading(true)}>
              <Upload aria-hidden /> Upload
            </Button>
          </Can>
        }
      />
      <div className="flex flex-wrap items-center gap-3 px-6 pb-3">
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onBlur={() => url.set({ q: q || null })}
          placeholder="Search by file name"
          aria-label="Search documents"
          className="w-64"
        />
        <Select aria-label="Category" value={category} onChange={(e) => url.set({ category: e.target.value || null })} className="w-auto min-w-40">
          <option value="">All categories</option>
          {DocumentCategory.options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
        {!projectId && (
          <Select aria-label="Project" value={projectFilter} onChange={(e) => url.set({ project: e.target.value || null })} className="w-auto min-w-44">
            <option value="">All projects</option>
            {projects?.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        )}
        {isFetching && !isLoading && <span className="text-xs text-slate-500">Updating…</span>}
      </div>

      <div className="mx-6">
        {error ? (
          <div className="rounded-card border border-line bg-surface">
            <ErrorState error={error} onRetry={() => refetch()} />
          </div>
        ) : isLoading ? (
          <div className="rounded-card border border-line bg-surface">
            <TableSkeleton rows={6} cols={5} />
          </div>
        ) : (
          <DataTable
            // The project column only exists on the global page, so each layout keeps its own column choices.
            tableId={projectId ? "project-documents" : "documents"}
            label="Documents"
            data={docs ?? []}
            columns={columns}
            getRowId={(d) => d.id}
            selectable
            exportName={projectId ? `${project?.name ?? "project"}-documents`.replace(/\s+/g, "-").toLowerCase() : "documents"}
            empty={
              <EmptyState
                icon={Icons.document}
                title={debounced || category ? "No documents match" : "No documents yet"}
                description={debounced || category ? "Try a different name or category." : "Upload BRDs, designs, SOPs and meeting minutes so the team works from one copy."}
                action={
                  canUpload && !debounced && !category ? (
                    <Button variant="primary" onClick={() => setUploading(true)}>
                      Upload document
                    </Button>
                  ) : undefined
                }
              />
            }
          />
        )}
      </div>

      {uploading && <UploadDialog projectId={projectId ?? projectFilter} onClose={() => setUploading(false)} />}
      {checkingIn && <CheckInDialog doc={checkingIn} onClose={() => setCheckingIn(null)} />}
      {history && <HistoryDialog doc={history} onClose={() => setHistory(null)} />}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.fileName ?? "document"}?`}
        description="The document and all of its versions are removed for everyone."
        onConfirm={async () => {
          if (!deleting) return;
          await remove.mutateAsync(deleting.id);
          toast.success(`${deleting.fileName} deleted`);
        }}
      />
    </div>
  );
}

/** Document library columns. `projectName` is null inside a project, which drops the project column. */
function useDocumentColumns({
  users,
  meId,
  projectName,
  canCheckout,
  checkOut,
  onHistory,
  onCheckIn,
  onDelete,
}: {
  users: Map<string, User>;
  meId: string;
  projectName: Map<string, string> | null;
  canCheckout: boolean;
  checkOut: ReturnType<typeof useCheckOut>["mutate"];
  onHistory: (d: ProjectDocument) => void;
  onCheckIn: (d: ProjectDocument) => void;
  /** Set only for roles the API lets delete (Administrator, ProjectManager). */
  onDelete?: (d: ProjectDocument) => void;
}): ColumnDef<ProjectDocument, unknown>[] {
  return useMemo<ColumnDef<ProjectDocument, unknown>[]>(() => {
    const userName = (id: string | null | undefined) => (id ? users.get(id)?.fullName : undefined);
    const holderName = (d: ProjectDocument) => (d.checkedOutById ? (userName(d.checkedOutById) ?? "someone") : undefined);
    const columns: ColumnDef<ProjectDocument, unknown>[] = [
      {
        id: "name",
        header: "Name",
        size: 280,
        accessorFn: (d) => d.fileName,
        sortingFn: "alphanumeric",
        cell: ({ row }) => {
          const d = row.original;
          const mine = d.checkedOutById === meId;
          return (
            <div className="flex items-center gap-2">
              <FileText className="size-4 shrink-0 text-slate-400" aria-hidden />
              <a href={api.url(`documents/${d.id}/download`)} className="truncate font-medium text-slate-900 hover:underline">
                {d.fileName}
              </a>
              {d.isCheckedOut && (
                <Lozenge tone={mine ? "blue" : "amber"}>
                  <Lock className="mr-1 inline size-3" aria-hidden />
                  {mine ? "Checked out by you" : `Checked out by ${holderName(d)}`}
                </Lozenge>
              )}
              {d.workItemId && <Lozenge tone="neutral">Task attachment</Lozenge>}
            </div>
          );
        },
        meta: { label: "Name", grow: true },
      },
    ];
    if (projectName) {
      columns.push({
        id: "project",
        header: "Project",
        size: 160,
        accessorFn: (d) => projectName.get(d.projectId),
        sortingFn: "text",
        sortUndefined: "last",
        cell: ({ row }) => <span className="text-slate-700">{projectName.get(row.original.projectId) ?? "—"}</span>,
        meta: { label: "Project", csv: (d) => projectName.get(d.projectId) ?? "" },
      });
    }
    columns.push(
      {
        id: "category",
        header: "Category",
        size: 136,
        accessorFn: (d) => DocumentCategory.label(d.category),
        sortingFn: "text",
        cell: ({ getValue }) => <span className="text-slate-700">{getValue() as string}</span>,
        meta: { label: "Category" },
      },
      {
        id: "version",
        header: "Version",
        size: 80,
        accessorFn: (d) => d.version,
        sortingFn: "alphanumeric",
        cell: ({ row }) => <span className="font-medium tabular-nums text-xs text-slate-700">v{row.original.version}</span>,
        meta: { label: "Version" },
      },
      {
        id: "updated",
        header: "Last updated",
        size: 184,
        accessorFn: (d) => latest(d)?.createdAt,
        sortingFn: "text",
        sortUndefined: "last",
        cell: ({ row }) => {
          const v = latest(row.original);
          return v ? (
            <span className="text-slate-600" title={formatDateTime(v.createdAt)}>
              {formatRelative(v.createdAt)} by {userName(v.uploadedById) ?? "Unknown"}
            </span>
          ) : (
            <span className="text-slate-600">—</span>
          );
        },
        meta: { label: "Last updated", csv: (d) => latest(d)?.createdAt.slice(0, 10) ?? "" },
      },
      {
        id: "updatedBy",
        header: "Updated by",
        size: 160,
        accessorFn: (d) => {
          const v = latest(d);
          return v ? (userName(v.uploadedById) ?? "Unknown") : undefined;
        },
        sortingFn: "text",
        sortUndefined: "last",
        cell: ({ getValue }) => <span className="text-slate-700">{(getValue() as string | undefined) ?? "—"}</span>,
        meta: { label: "Updated by", defaultHidden: true },
      },
      {
        id: "checkedOutBy",
        header: "Checked out by",
        size: 160,
        accessorFn: holderName,
        sortingFn: "text",
        sortUndefined: "last",
        cell: ({ getValue }) => <span className="text-slate-700">{(getValue() as string | undefined) ?? ""}</span>,
        meta: { label: "Checked out by", defaultHidden: true },
      },
      {
        id: "actions",
        header: () => <span className="sr-only">Actions</span>,
        size: 48,
        enableSorting: false,
        enableHiding: false,
        enableResizing: false,
        cell: ({ row }) => {
          const d = row.original;
          const mine = d.checkedOutById === meId;
          return (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="icon-sm" variant="ghost" aria-label={`Actions for ${d.fileName}`}>
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem asChild>
                  <a href={api.url(`documents/${d.id}/download`)}>
                    <Download /> Download
                  </a>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => onHistory(d)}>
                  <History /> Version history
                </DropdownMenuItem>
                {canCheckout && (
                  <>
                    <DropdownMenuSeparator />
                    {!d.isCheckedOut && (
                      <DropdownMenuItem
                        onSelect={() =>
                          checkOut(d.id, { onSuccess: () => toast.success(`${d.fileName} checked out. Others can't upload a new version until you check it in.`) })
                        }
                      >
                        <Lock /> Check out to edit
                      </DropdownMenuItem>
                    )}
                    {mine && (
                      <DropdownMenuItem onSelect={() => onCheckIn(d)}>
                        <Upload /> Check in new version
                      </DropdownMenuItem>
                    )}
                  </>
                )}
                {onDelete && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem danger onSelect={() => onDelete(d)}>
                      <Trash2 /> Delete
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          );
        },
        meta: { label: "Actions", csv: () => "", actions: true },
      },
    );
    return columns;
  }, [users, meId, projectName, canCheckout, checkOut, onHistory, onCheckIn, onDelete]);
}

function FilePicker({ file, onFile, error }: { file: File | null; onFile: (f: File | null) => void; error?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  return (
    <div>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          onFile(e.dataTransfer.files[0] ?? null);
        }}
        className={cn(
          "flex flex-col items-center justify-center gap-1 rounded-md border border-dashed px-4 py-6 text-center text-[13px]",
          over ? "border-brand-blue bg-brand-50" : error ? "border-red-400" : "border-slate-300",
        )}
      >
        {file ? (
          <p className="font-medium text-slate-900">
            {file.name} <span className="font-normal text-slate-500">({formatBytes(file.size)})</span>
          </p>
        ) : (
          <p className="text-slate-600">Drop a file here or</p>
        )}
        <Button size="sm" type="button" onClick={() => input.current?.click()}>
          {file ? "Choose another file" : "Browse"}
        </Button>
        <input ref={input} type="file" className="sr-only" aria-label="File" onChange={(e) => onFile(e.target.files?.[0] ?? null)} />
      </div>
      {error ? <p className="mt-1 text-xs text-red-600">{error}</p> : <p className="mt-1 text-xs text-slate-500">Up to 50 MB.</p>}
    </div>
  );
}

function validateFile(file: File | null) {
  if (!file) return "Choose a file";
  if (file.size === 0) return "This file is empty";
  if (file.size > MAX_UPLOAD_BYTES) return `This file is ${formatBytes(file.size)}. The limit is 50 MB.`;
  return null;
}

function UploadDialog({ projectId, onClose }: { projectId?: string; onClose: () => void }) {
  const upload = useUploadDocument();
  const { data: projects } = useProjects();
  const [project, setProject] = useState(projectId ?? "");
  const [category, setCategory] = useState<DocCategoryName>("Other");
  const [notes, setNotes] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<{ project?: string; file?: string }>({});

  const submit = async () => {
    const next = { project: project ? undefined : "Choose a project", file: validateFile(file) ?? undefined };
    setErrors(next);
    if (next.project || next.file || !file) return;
    try {
      const doc = await upload.mutateAsync({ projectId: project, category, changeNotes: notes.trim() || null, file });
      toast.success(`${doc.fileName} uploaded as v${doc.version}`);
      onClose();
    } catch {
      // Already reported by the mutation cache (toast); stay open so nothing is lost.
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        title="Upload document"
        footer={
          <>
            <Button onClick={onClose}>Cancel</Button>
            <Button variant="primary" onClick={submit} loading={upload.isPending}>
              Upload
            </Button>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          {!projectId && (
            <Field label="Project" htmlFor="up-project" required error={errors.project} className="sm:col-span-2">
              <Select id="up-project" value={project} onChange={(e) => setProject(e.target.value)}>
                <option value="">Choose a project</option>
                {projects?.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <Field label="Category" htmlFor="up-cat" className="sm:col-span-2">
            <Select id="up-cat" value={category} onChange={(e) => setCategory(e.target.value as DocCategoryName)}>
              {DocumentCategory.options
                .filter((o) => o.value !== "Attachment")
                .map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
            </Select>
          </Field>
          <div className="sm:col-span-2">
            <FilePicker file={file} onFile={setFile} error={errors.file} />
          </div>
          <Field label="Notes" htmlFor="up-notes" className="sm:col-span-2">
            <Textarea id="up-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional, e.g. 'Signed-off copy'" />
          </Field>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function CheckInDialog({ doc, onClose }: { doc: ProjectDocument; onClose: () => void }) {
  const checkIn = useCheckInFile();
  const [file, setFile] = useState<File | null>(null);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | undefined>();

  const submit = async () => {
    const err = validateFile(file);
    setError(err ?? undefined);
    if (err || !file) return;
    try {
      const updated = await checkIn.mutateAsync({ id: doc.id, file, changeNotes: notes.trim() || null });
      toast.success(`${updated.fileName} is now v${updated.version}`);
      onClose();
    } catch {
      // Already reported by the mutation cache (toast); stay open so nothing is lost.
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        title={`Check in ${doc.fileName}`}
        description={`Currently v${doc.version}. Checking in creates the next version and releases your lock.`}
        footer={
          <>
            <Button onClick={onClose}>Cancel</Button>
            <Button variant="primary" onClick={submit} loading={checkIn.isPending}>
              Check in
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <FilePicker file={file} onFile={setFile} error={error} />
          <Field label="What changed?" htmlFor="ci-notes">
            <Textarea id="ci-notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function HistoryDialog({ doc, onClose }: { doc: ProjectDocument; onClose: () => void }) {
  const users = useUserMap();
  const versions = [...doc.versions].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title="Version history" description={doc.fileName} footer={<Button onClick={onClose}>Close</Button>}>
        {versions.length === 0 ? (
          <p className="text-[13px] text-slate-500">No versions recorded.</p>
        ) : (
          <ol className="flex flex-col">
            {versions.map((v, i) => (
              <li key={v.id} className="flex gap-3 border-b border-slate-100 py-2.5 last:border-b-0">
                <span className="w-12 shrink-0 font-medium tabular-nums text-xs font-medium text-slate-700">v{v.version}</span>
                <div className="min-w-0 flex-1 text-[13px]">
                  <p className="text-slate-900">
                    {users.get(v.uploadedById)?.fullName ?? "Unknown"}
                    {i === 0 && <span className="ml-2 text-xs text-emerald-700">Current</span>}
                  </p>
                  {v.changeNotes && <p className="text-slate-600">{v.changeNotes}</p>}
                  <p className="text-xs text-slate-500">{formatDateTime(v.createdAt)}</p>
                </div>
              </li>
            ))}
          </ol>
        )}
        <p className="mt-3 text-xs text-slate-500">Only the current version can be downloaded; the server doesn&apos;t serve older files.</p>
      </DialogContent>
    </Dialog>
  );
}

export function ProjectDocumentsView() {
  const { projectId } = useParams<{ projectId: string }>();
  return <DocumentsView projectId={projectId} />;
}
