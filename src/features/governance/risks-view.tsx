"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import type { ColumnDef } from "@tanstack/react-table";
import { Plus } from "lucide-react";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { DataTable } from "@/components/data-table/data-table";
import { deleteColumn } from "@/components/data-table/delete-column";
import { ConfirmDialog, PageHeader, Panel } from "@/components/shared/page";
import { EmptyState, ErrorState, LimitationNote, TableSkeleton } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Field, Select, Textarea } from "@/components/ui/form-controls";
import { Dialog, DialogContent } from "@/components/ui/overlays";
import { Can, useCan } from "@/features/auth/session-context";
import { useProject } from "@/features/projects/api";
import { Icons } from "@/lib/ui/icons";
import { RiskLevel, RiskStatus } from "@/lib/api/enums";
import type { Risk } from "@/lib/api/types";
import { useDeleteRecord } from "@/lib/api/use-delete";
import { qk } from "@/lib/query-keys";
import { cn } from "@/lib/utils";
import { riskScore, useCreateRisk, useRiskStatus, useRisks } from "./api";
import { CountTabs, LevelText, SearchBox, StatusMenu } from "./shared";

type Tab = "all" | "Open" | "Upcoming" | "Closed";
type RiskStatusName = keyof typeof RiskStatus.def;
const LEVELS = ["High", "Medium", "Low"] as const;
const levelRank = new Map<string, number>(RiskLevel.names.map((l, i) => [l, i]));
const statusRank = new Map<string, number>(RiskStatus.names.map((s, i) => [s, i]));

/** RSK-01..03: risk register with impact × probability, mitigation and Red/Upcoming/Closed views. */
export function RisksView() {
  const { projectId } = useParams<{ projectId: string }>();
  const { data: project } = useProject(projectId);
  const { data: risks, isLoading, error, refetch } = useRisks(projectId);
  const setStatus = useRiskStatus(projectId);
  const canManage = useCan("risk.manage");
  const baseColumns = useRiskColumns(canManage, setStatus.mutate);
  const canDelete = useCan("record.delete");
  const [deleting, setDeleting] = useState<Risk | null>(null);
  const remove = useDeleteRecord("risks", qk.risks(projectId));
  const columns = useMemo(
    () => (canDelete ? [...baseColumns, deleteColumn<Risk>((r) => r.riskCode, setDeleting)] : baseColumns),
    [baseColumns, canDelete],
  );
  const [tab, setTab] = useState<Tab>("Open");
  const [q, setQ] = useState("");
  const [cell, setCell] = useState<{ impact: string; probability: string } | null>(null);
  const [creating, setCreating] = useState(false);

  const count = (s: Tab) => (s === "all" ? risks?.length ?? 0 : (risks ?? []).filter((r) => r.status === s).length);
  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (risks ?? [])
      .filter(
        (r) =>
          (tab === "all" || r.status === tab) &&
          (!cell || (r.impact === cell.impact && r.probability === cell.probability)) &&
          (!needle || r.description.toLowerCase().includes(needle) || r.riskCode.toLowerCase().includes(needle) || (r.mitigation ?? "").toLowerCase().includes(needle)),
      )
      .sort((a, b) => riskScore(b) - riskScore(a));
  }, [risks, tab, cell, q]);

  const active = (risks ?? []).filter((r) => r.status !== "Closed");

  return (
    <div className="pb-10">
      <PageHeader
        crumbs={[{ label: "Projects", href: "/projects" }, { label: project?.name ?? "…" }]}
        title="Risks"
        actions={
          <Can cap="risk.manage">
            <Button variant="primary" onClick={() => setCreating(true)}>
              <Plus aria-hidden /> Log risk
            </Button>
          </Can>
        }
      />
      <div className="grid gap-4 px-6 xl:grid-cols-[1fr_280px]">
        <div className="min-w-0">
          <CountTabs
            value={tab}
            onChange={setTab}
            tabs={[
              { key: "Open", label: "Open", count: count("Open") },
              { key: "Upcoming", label: "Upcoming", count: count("Upcoming") },
              { key: "Closed", label: "Closed", count: count("Closed") },
              { key: "all", label: "All", count: count("all") },
            ]}
          />
          <div className="flex flex-wrap items-center gap-3 py-3">
            <SearchBox value={q} onChange={setQ} placeholder="Search risks" />
            {cell && (
              <button type="button" onClick={() => setCell(null)} className="rounded-md bg-brand-50 px-2 py-1 text-xs font-medium text-brand-700">
                Impact {cell.impact} × probability {cell.probability} ✕
              </button>
            )}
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
              tableId="risks"
              label="Risk register"
              data={rows}
              columns={columns}
              getRowId={(r) => r.id}
              selectable
              exportName={`${project?.name ?? "project"}-risks`.replace(/\s+/g, "-").toLowerCase()}
              empty={
                <EmptyState
                  icon={Icons.shieldWarning}
                  title={risks?.length ? "No risks in this view" : "No risks logged"}
                  description={risks?.length ? "Try another tab or clear the search." : "Log risks early so the team can plan mitigation."}
                />
              }
            />
          )}
        </div>

        <aside className="flex flex-col gap-4">
          <Panel title="Risk matrix" icon={Icons.heatmap} tone="red" bodyClassName="p-4">
            <HeatGrid risks={active} selected={cell} onSelect={setCell} />
            <p className="mt-3 text-xs text-slate-500">Open and upcoming risks. Select a cell to filter the register.</p>
          </Panel>
          <LimitationNote>
            Risks open on the server are shown under Open (the BRD&apos;s &quot;Red&quot; list) until the business confirms how a risk turns red.
          </LimitationNote>
        </aside>
      </div>
      {creating && <CreateRiskDialog projectId={projectId} onClose={() => setCreating(false)} />}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.riskCode ?? "risk"}?`}
        description="The risk is removed from the register for everyone."
        onConfirm={async () => {
          if (!deleting) return;
          await remove.mutateAsync(deleting.id);
          toast.success(`${deleting.riskCode} deleted`);
        }}
      />
    </div>
  );
}

type MoveRisk = ReturnType<typeof useRiskStatus>["mutate"];

/** Risk register columns. Rows arrive sorted by score, highest first. */
function useRiskColumns(canManage: boolean, move: MoveRisk): ColumnDef<Risk, unknown>[] {
  return useMemo<ColumnDef<Risk, unknown>[]>(
    () => [
      {
        id: "key",
        header: "Key",
        size: 88,
        accessorFn: (r) => r.riskCode,
        sortingFn: "alphanumeric",
        cell: ({ row }) => <span className="font-medium tabular-nums text-xs text-slate-500">{row.original.riskCode}</span>,
        meta: { label: "Key" },
      },
      {
        id: "description",
        header: "Risk",
        size: 260,
        accessorFn: (r) => r.description,
        sortingFn: "text",
        cell: ({ row }) => {
          const r = row.original;
          return (
            <div className="whitespace-normal py-0.5">
              <p className="text-slate-900">{r.description}</p>
              {r.mitigation && (
                <p className="mt-1 text-xs text-slate-500">
                  <span className="font-medium text-slate-600">Mitigation:</span> {r.mitigation}
                </p>
              )}
            </div>
          );
        },
        meta: { label: "Risk", grow: true },
      },
      {
        id: "impact",
        header: "Impact",
        size: 96,
        accessorFn: (r) => r.impact,
        sortingFn: (a, b) => (levelRank.get(a.original.impact) ?? -1) - (levelRank.get(b.original.impact) ?? -1),
        sortDescFirst: true,
        cell: ({ row }) => <LevelText level={row.original.impact} />,
        meta: { label: "Impact", csv: (r) => RiskLevel.label(r.impact) },
      },
      {
        id: "probability",
        header: "Probability",
        size: 104,
        accessorFn: (r) => r.probability,
        sortingFn: (a, b) => (levelRank.get(a.original.probability) ?? -1) - (levelRank.get(b.original.probability) ?? -1),
        sortDescFirst: true,
        cell: ({ row }) => <LevelText level={row.original.probability} />,
        meta: { label: "Probability", csv: (r) => RiskLevel.label(r.probability) },
      },
      {
        id: "score",
        header: "Score",
        size: 72,
        accessorFn: (r) => riskScore(r),
        sortingFn: "basic",
        sortDescFirst: true,
        cell: ({ row }) => <ScoreChip score={riskScore(row.original)} />,
        meta: { label: "Score" },
      },
      {
        id: "status",
        header: "Status",
        size: 136,
        accessorFn: (r) => r.status,
        sortingFn: (a, b) => (statusRank.get(a.original.status) ?? 0) - (statusRank.get(b.original.status) ?? 0),
        cell: ({ row }) => {
          const r = row.original;
          return (
            <StatusMenu
              status={r.status as RiskStatusName}
              options={RiskStatus.options}
              disabled={!canManage}
              label={r.riskCode}
              onChange={(status) => move({ id: r.id, status }, { onSuccess: () => toast.success(`${r.riskCode} moved to ${RiskStatus.label(status)}`) })}
            />
          );
        },
        meta: { label: "Status", csv: (r) => RiskStatus.label(r.status) },
      },
      {
        id: "mitigation",
        header: "Mitigation",
        size: 240,
        accessorFn: (r) => r.mitigation ?? "",
        sortingFn: "text",
        cell: ({ row }) => <span className="text-slate-600">{row.original.mitigation ?? ""}</span>,
        meta: { label: "Mitigation", defaultHidden: true },
      },
    ],
    [canManage, move],
  );
}

function ScoreChip({ score }: { score: number }) {
  const tone = score >= 6 ? "bg-red-100 text-red-800" : score >= 3 ? "bg-amber-100 text-amber-900" : "bg-slate-100 text-slate-700";
  return <span className={cn("inline-flex h-5 min-w-6 items-center justify-center rounded px-1.5 text-xs font-semibold tabular-nums", tone)}>{score}</span>;
}

function HeatGrid({
  risks,
  selected,
  onSelect,
}: {
  risks: Risk[];
  selected: { impact: string; probability: string } | null;
  onSelect: (c: { impact: string; probability: string } | null) => void;
}) {
  return (
    <div className="grid grid-cols-[auto_repeat(3,1fr)] gap-1 text-xs">
      <span />
      {(["Low", "Medium", "High"] as const).map((p) => (
        <span key={p} className="pb-1 text-center text-slate-500">
          {p}
        </span>
      ))}
      {LEVELS.map((impact) => (
        <div key={impact} className="contents">
          <span className="flex items-center pr-1.5 text-slate-500">{impact}</span>
          {(["Low", "Medium", "High"] as const).map((probability) => {
            const n = risks.filter((r) => r.impact === impact && r.probability === probability).length;
            const score = riskScore({ impact, probability });
            const isSel = selected?.impact === impact && selected.probability === probability;
            return (
              <button
                key={probability}
                type="button"
                onClick={() => onSelect(isSel ? null : { impact, probability })}
                aria-pressed={isSel}
                aria-label={`Impact ${impact}, probability ${probability}: ${n} risk${n === 1 ? "" : "s"}`}
                className={cn(
                  "flex aspect-square items-center justify-center rounded-card bg-linear-to-br text-sm font-semibold tabular-nums shadow-[inset_0_1px_0_rgb(255_255_255/0.25)] transition-[transform,box-shadow] hover:-translate-y-px hover:shadow-popover",
                  // A real heat map: green (low exposure) through amber to red (high).
                  score >= 9
                    ? "from-red-500 to-red-600 text-white"
                    : score >= 6
                      ? "from-orange-400 to-orange-500 text-white"
                      : score >= 3
                        ? "from-amber-300 to-amber-400 text-amber-950"
                        : score >= 2
                          ? "from-lime-200 to-lime-300 text-lime-950"
                          : "from-emerald-200 to-emerald-300 text-emerald-950",
                  n === 0 && "font-normal opacity-45",
                  isSel && "ring-2 ring-brand-blue ring-offset-2",
                )}
              >
                {n}
              </button>
            );
          })}
        </div>
      ))}
      <span />
      <span className="col-span-3 pt-1 text-center text-slate-500">Probability →</span>
    </div>
  );
}

const schema = z.object({
  description: z.string().trim().min(5, "Describe the risk in a sentence").max(1000),
  impact: z.enum(RiskLevel.tuple),
  probability: z.enum(RiskLevel.tuple),
  mitigation: z.string().max(1000),
});
type Values = z.infer<typeof schema>;

function CreateRiskDialog({ projectId, onClose }: { projectId: string; onClose: () => void }) {
  const create = useCreateRisk(projectId);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { description: "", impact: "Medium", probability: "Medium", mitigation: "" } });

  const onSubmit = async (v: Values) => {
    try {
      const r = await create.mutateAsync({ description: v.description.trim(), impact: v.impact, probability: v.probability, mitigation: v.mitigation.trim() || null });
      toast.success(`${r.riskCode} logged`);
      onClose();
    } catch {
      // Already reported by the mutation cache (toast); stay open so nothing is lost.
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        title="Log risk"
        footer={
          <>
            <Button onClick={onClose}>Cancel</Button>
            <Button variant="primary" type="submit" form="risk-form" loading={isSubmitting}>
              Log risk
            </Button>
          </>
        }
      >
        <form id="risk-form" onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4 sm:grid-cols-2">
          <Field label="Risk" htmlFor="rk-desc" required error={errors.description?.message} className="sm:col-span-2">
            <Textarea id="rk-desc" rows={3} autoFocus {...register("description")} placeholder="What could go wrong, and what would it affect?" aria-invalid={errors.description ? true : undefined} />
          </Field>
          <Field label="Impact" htmlFor="rk-impact">
            <Select id="rk-impact" {...register("impact")}>
              {RiskLevel.options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Probability" htmlFor="rk-prob">
            <Select id="rk-prob" {...register("probability")}>
              {RiskLevel.options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Mitigation plan" htmlFor="rk-mit" className="sm:col-span-2">
            <Textarea id="rk-mit" rows={3} {...register("mitigation")} />
          </Field>
        </form>
      </DialogContent>
    </Dialog>
  );
}
