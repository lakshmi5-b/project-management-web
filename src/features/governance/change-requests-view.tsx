"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import type { ColumnDef } from "@tanstack/react-table";
import { MoreHorizontal, Plus, Trash2 } from "lucide-react";
import { useParams } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { DataTable } from "@/components/data-table/data-table";
import { StatusBadge } from "@/components/shared/indicators";
import { ConfirmDialog, PageHeader, Panel } from "@/components/shared/page";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form-controls";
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
import { useProject } from "@/features/projects/api";
import { Icons } from "@/lib/ui/icons";
import { ChangeRequestStatus } from "@/lib/api/enums";
import type { ChangeRequest } from "@/lib/api/types";
import { formatAmount } from "@/lib/format";
import { useDeleteRecord } from "@/lib/api/use-delete";
import { qk } from "@/lib/query-keys";
import { useChangeRequestStatus, useChangeRequests, useCreateChangeRequest, useCrTemplates, useSaveCrTemplate } from "./api";
import { CountTabs, SearchBox } from "./shared";

type CrStatus = keyof typeof ChangeRequestStatus.def;
type Tab = CrStatus | "all";
type CrStep = { label: string; status: CrStatus; danger?: boolean };
const statusRank = new Map<string, number>(ChangeRequestStatus.names.map((s, i) => [s, i]));

/**
 * CR-01..03: change request log with cost/schedule impact, templates, and the
 * Draft → Submitted → Approved/Rejected approval path.
 */
export function ChangeRequestsView() {
  const { projectId } = useParams<{ projectId: string }>();
  const { data: project } = useProject(projectId);
  const { data: crs, isLoading, error, refetch } = useChangeRequests(projectId);
  const setStatus = useChangeRequestStatus(projectId);
  const canCreate = useCan("cr.create");
  const canApprove = useCan("cr.approve");
  const [tab, setTab] = useState<Tab>("all");
  const [q, setQ] = useState("");
  const [creating, setCreating] = useState(false);
  const canDelete = useCan("record.delete");
  const [deleting, setDeleting] = useState<ChangeRequest | null>(null);
  const remove = useDeleteRecord("changerequests", qk.changeRequests(projectId));

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (crs ?? []).filter(
      (c) =>
        (tab === "all" || c.approvalStatus === tab) &&
        (!needle || c.description.toLowerCase().includes(needle) || c.changeCode.toLowerCase().includes(needle) || c.requestor.toLowerCase().includes(needle)),
    );
  }, [crs, tab, q]);

  const approved = (crs ?? []).filter((c) => c.approvalStatus === "Approved");
  const totalCost = approved.reduce((s, c) => s + c.costImpact, 0);
  const totalDays = approved.reduce((s, c) => s + c.scheduleImpactDays, 0);

  const moveCr = setStatus.mutate;
  const move = useCallback(
    (c: ChangeRequest, status: CrStatus) =>
      moveCr({ id: c.id, status }, { onSuccess: () => toast.success(`${c.changeCode} ${ChangeRequestStatus.label(status).toLowerCase()}`) }),
    [moveCr],
  );

  /** Allowed next steps for the current user, following the CR approval path. */
  const actions = useCallback(
    (c: ChangeRequest): CrStep[] => {
      switch (c.approvalStatus) {
        case "Draft":
          return canCreate ? [{ label: "Submit for approval", status: "Submitted" }] : [];
        case "Submitted":
          return canApprove
            ? [
                { label: "Approve", status: "Approved" },
                { label: "Reject", status: "Rejected", danger: true },
              ]
            : [];
        case "Rejected":
          return canCreate ? [{ label: "Reopen as draft", status: "Draft" }] : [];
        default:
          return [];
      }
    },
    [canCreate, canApprove],
  );
  const columns = useCrColumns(actions, move, canDelete ? setDeleting : undefined);

  return (
    <div className="pb-10">
      <PageHeader
        crumbs={[{ label: "Projects", href: "/projects" }, { label: project?.name ?? "…" }]}
        title="Change requests"
        actions={
          <Can cap="cr.create">
            <Button variant="primary" onClick={() => setCreating(true)}>
              <Plus aria-hidden /> New change request
            </Button>
          </Can>
        }
      />
      <div className="grid gap-4 px-6 xl:grid-cols-[1fr_280px]">
        <div className="min-w-0">
          <CountTabs
            value={tab}
            onChange={setTab}
            tabs={(["all", ...ChangeRequestStatus.names] as Tab[]).map((t) => ({
              key: t,
              label: t === "all" ? "All" : ChangeRequestStatus.label(t),
              count: t === "all" ? crs?.length ?? 0 : (crs ?? []).filter((c) => c.approvalStatus === t).length,
            }))}
          />
          <div className="py-3">
            <SearchBox value={q} onChange={setQ} placeholder="Search change requests" />
          </div>
          {error ? (
            <div className="rounded-card border border-line bg-surface">
              <ErrorState error={error} onRetry={() => refetch()} />
            </div>
          ) : isLoading ? (
            <div className="rounded-card border border-line bg-surface">
              <TableSkeleton rows={5} cols={5} />
            </div>
          ) : (
            <DataTable
              tableId="change-requests"
              label="Change requests"
              data={rows}
              columns={columns}
              getRowId={(c) => c.id}
              selectable
              exportName={`${project?.name ?? "project"}-change-requests`.replace(/\s+/g, "-").toLowerCase()}
              empty={
                <EmptyState
                  icon={Icons.diff}
                  title={crs?.length ? "Nothing in this view" : "No change requests"}
                  description={crs?.length ? "Try another tab or clear the search." : "Log scope changes here so cost and schedule impact are approved before work starts."}
                />
              }
            />
          )}
        </div>
        <aside className="flex flex-col gap-4">
          <Panel title="Approved changes" icon={Icons.checkCircle} tone="green" bodyClassName="px-4 py-3 text-[13px]">
            <dl className="grid grid-cols-2 gap-3">
              <div>
                <dt className="text-xs text-slate-500">Count</dt>
                <dd className="text-lg font-semibold tabular-nums">{approved.length}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Schedule</dt>
                <dd className="text-lg font-semibold tabular-nums">{totalDays ? `${totalDays > 0 ? "+" : ""}${totalDays} d` : "—"}</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-xs text-slate-500">Cost impact</dt>
                <dd className="text-lg font-semibold tabular-nums">{formatAmount(totalCost)}</dd>
              </div>
            </dl>
          </Panel>
          <TemplatesPanel />
        </aside>
      </div>
      {creating && <CreateCrDialog projectId={projectId} onClose={() => setCreating(false)} />}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.changeCode ?? "change request"}?`}
        description="The change request and its approval history are removed for everyone."
        onConfirm={async () => {
          if (!deleting) return;
          await remove.mutateAsync(deleting.id);
          toast.success(`${deleting.changeCode} deleted`);
        }}
      />
    </div>
  );
}

const formatDays = (d: number) => (d ? `${d > 0 ? "+" : ""}${d} d` : "—");

/** Change request log columns. */
function useCrColumns(
  actions: (c: ChangeRequest) => CrStep[],
  move: (c: ChangeRequest, status: CrStatus) => void,
  onDelete?: (c: ChangeRequest) => void,
): ColumnDef<ChangeRequest, unknown>[] {
  return useMemo<ColumnDef<ChangeRequest, unknown>[]>(
    () => [
      {
        id: "key",
        header: "Key",
        size: 88,
        accessorFn: (c) => c.changeCode,
        sortingFn: "alphanumeric",
        cell: ({ row }) => <span className="font-medium tabular-nums text-xs text-slate-500">{row.original.changeCode}</span>,
        meta: { label: "Key" },
      },
      {
        id: "description",
        header: "Change",
        size: 260,
        accessorFn: (c) => c.description,
        sortingFn: "text",
        cell: ({ row }) => {
          const c = row.original;
          return (
            <div className="whitespace-normal py-0.5">
              <p className="text-slate-900">{c.description}</p>
              {c.impact && (
                <p className="mt-1 text-xs text-slate-500">
                  <span className="font-medium text-slate-600">Impact:</span> {c.impact}
                </p>
              )}
            </div>
          );
        },
        meta: { label: "Change", grow: true },
      },
      {
        id: "requestor",
        header: "Requested by",
        size: 144,
        accessorFn: (c) => c.requestor,
        sortingFn: "text",
        cell: ({ row }) => <span className="text-slate-700">{row.original.requestor}</span>,
        meta: { label: "Requested by" },
      },
      {
        id: "cost",
        header: "Cost impact",
        size: 120,
        accessorFn: (c) => c.costImpact,
        sortingFn: "basic",
        cell: ({ row }) => (
          <span className="tabular-nums text-slate-900">{row.original.costImpact ? formatAmount(row.original.costImpact) : "—"}</span>
        ),
        meta: { label: "Cost impact", align: "right" },
      },
      {
        id: "schedule",
        header: "Schedule",
        size: 96,
        accessorFn: (c) => c.scheduleImpactDays,
        sortingFn: "basic",
        cell: ({ row }) => <span className="tabular-nums text-slate-900">{formatDays(row.original.scheduleImpactDays)}</span>,
        meta: { label: "Schedule impact (days)", align: "right" },
      },
      {
        id: "status",
        header: "Status",
        size: 112,
        accessorFn: (c) => c.approvalStatus,
        sortingFn: (a, b) => (statusRank.get(a.original.approvalStatus) ?? 0) - (statusRank.get(b.original.approvalStatus) ?? 0),
        cell: ({ row }) => <StatusBadge status={row.original.approvalStatus} />,
        meta: { label: "Status", csv: (c) => ChangeRequestStatus.label(c.approvalStatus) },
      },
      {
        id: "impact",
        header: "Impact",
        size: 240,
        accessorFn: (c) => c.impact ?? "",
        sortingFn: "text",
        cell: ({ row }) => <span className="text-slate-600">{row.original.impact ?? ""}</span>,
        meta: { label: "Impact", defaultHidden: true },
      },
      {
        id: "actions",
        header: () => <span className="sr-only">Actions</span>,
        size: 48,
        enableSorting: false,
        enableHiding: false,
        enableResizing: false,
        cell: ({ row }) => {
          const c = row.original;
          const acts = actions(c);
          if (acts.length === 0 && !onDelete) return null;
          return (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="icon-sm" variant="ghost" aria-label={`Actions for ${c.changeCode}`}>
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {acts.map((a) => (
                  <DropdownMenuItem key={a.status} danger={a.danger} onSelect={() => move(c, a.status)}>
                    {a.label}
                  </DropdownMenuItem>
                ))}
                {onDelete && (
                  <>
                    {acts.length > 0 && <DropdownMenuSeparator />}
                    <DropdownMenuItem danger onSelect={() => onDelete(c)}>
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
    ],
    [actions, move, onDelete],
  );
}

function TemplatesPanel() {
  const { data } = useCrTemplates();
  return (
    <Panel title="Templates" icon={Icons.template} tone="violet" bodyClassName="py-1">
      {!data?.length ? (
        <p className="px-4 py-3 text-[13px] text-slate-500">No templates yet. Save one when you create a change request.</p>
      ) : (
        <ul>
          {data.map((t) => (
            <li key={t.id} className="px-4 py-2 text-[13px]">
              <p className="font-medium text-slate-900">{t.name}</p>
              {t.descriptionTemplate && <p className="line-clamp-2 text-xs text-slate-500">{t.descriptionTemplate}</p>}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

const schema = z
  .object({
    templateId: z.string(),
    requestor: z.string().trim().min(2, "Who asked for this change?").max(150),
    description: z.string().trim().min(5, "Describe the change").max(2000),
    impact: z.string().max(2000),
    costImpact: z.string().regex(/^-?\d+(\.\d{1,2})?$/, "Enter an amount, e.g. 25000"),
    scheduleImpactDays: z.string().regex(/^-?\d{1,4}$/, "Enter whole days"),
    saveTemplate: z.boolean(),
    templateName: z.string(),
  })
  .refine((v) => !v.saveTemplate || v.templateName.trim().length > 1, { path: ["templateName"], message: "Name the template" });
type Values = z.infer<typeof schema>;

function CreateCrDialog({ projectId, onClose }: { projectId: string; onClose: () => void }) {
  const create = useCreateChangeRequest(projectId);
  const saveTemplate = useSaveCrTemplate();
  const { data: templates } = useCrTemplates();
  const me = useSession();
  const {
    register,
    handleSubmit,
    setValue,
    control,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { templateId: "", requestor: me.fullName, description: "", impact: "", costImpact: "0", scheduleImpactDays: "0", saveTemplate: false, templateName: "" },
  });
  const wantsTemplate = useWatch({ control, name: "saveTemplate" });

  const applyTemplate = (id: string) => {
    const t = templates?.find((x) => x.id === id);
    if (!t) return;
    if (t.descriptionTemplate) setValue("description", t.descriptionTemplate);
    if (t.impactTemplate) setValue("impact", t.impactTemplate);
  };

  const onSubmit = async (v: Values) => {
    let cr;
    try {
      cr = await create.mutateAsync({
        requestor: v.requestor.trim(),
        description: v.description.trim(),
        impact: v.impact.trim() || null,
        costImpact: Number(v.costImpact),
        scheduleImpactDays: Number(v.scheduleImpactDays),
        templateId: v.templateId || null,
      });
    } catch {
      return; // already reported by the mutation cache; keep the form open
    }
    if (v.saveTemplate) {
      try {
        await saveTemplate.mutateAsync({ name: v.templateName.trim(), descriptionTemplate: v.description.trim(), impactTemplate: v.impact.trim() || null });
      } catch {
        // The change request is saved; only the template failed (already reported). Close anyway so
        // a retry doesn't create a second change request.
      }
    }
    toast.success(`${cr.changeCode} saved as draft`);
    onClose();
  };

  const err = (k: keyof Values) => errors[k]?.message;

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        size="lg"
        title="New change request"
        description="It's saved as a draft. Submit it for approval from the list."
        footer={
          <>
            <Button onClick={onClose}>Cancel</Button>
            <Button variant="primary" type="submit" form="cr-form" loading={isSubmitting}>
              Save draft
            </Button>
          </>
        }
      >
        <form id="cr-form" onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4 sm:grid-cols-2">
          {!!templates?.length && (
            <Field label="Start from template" htmlFor="cr-tpl" className="sm:col-span-2">
              <Select id="cr-tpl" {...register("templateId", { onChange: (e) => applyTemplate(e.target.value) })}>
                <option value="">Blank</option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <Field label="Requested by" htmlFor="cr-req" required error={err("requestor")} className="sm:col-span-2">
            <Input id="cr-req" {...register("requestor")} aria-invalid={errors.requestor ? true : undefined} />
          </Field>
          <Field label="Change" htmlFor="cr-desc" required error={err("description")} className="sm:col-span-2">
            <Textarea id="cr-desc" rows={4} autoFocus {...register("description")} aria-invalid={errors.description ? true : undefined} />
          </Field>
          <Field label="Impact" htmlFor="cr-impact" hint="Scope, teams or deliverables affected" className="sm:col-span-2">
            <Textarea id="cr-impact" rows={3} {...register("impact")} />
          </Field>
          <Field label="Cost impact" htmlFor="cr-cost" error={err("costImpact")}>
            <Input id="cr-cost" inputMode="decimal" {...register("costImpact")} aria-invalid={errors.costImpact ? true : undefined} />
          </Field>
          <Field label="Schedule impact (days)" htmlFor="cr-days" error={err("scheduleImpactDays")}>
            <Input id="cr-days" inputMode="numeric" {...register("scheduleImpactDays")} aria-invalid={errors.scheduleImpactDays ? true : undefined} />
          </Field>
          <div className="flex flex-col gap-2 sm:col-span-2">
            <label className="flex items-center gap-2 text-[13px] text-slate-700">
              <Checkbox {...register("saveTemplate")} /> Also save the text as a template
            </label>
            {wantsTemplate && (
              <Field label="Template name" htmlFor="cr-tname" required error={err("templateName")}>
                <Input id="cr-tname" {...register("templateName")} />
              </Field>
            )}
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
