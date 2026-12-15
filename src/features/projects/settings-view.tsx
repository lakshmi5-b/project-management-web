"use client";

import { ArrowRight, Lock, Pencil } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Lozenge, StatusBadge, UserAvatar, WorkItemStatusBadge } from "@/components/shared/indicators";
import { ConfirmDialog, DetailRow, PageHeader, Panel } from "@/components/shared/page";
import { ErrorState } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/misc";
import { useCan } from "@/features/auth/session-context";
import { useWorkItemWorkflow } from "@/features/work-items/api";
import { Icons } from "@/lib/ui/icons";
import { Priority, ProjectType, UserRole } from "@/lib/api/enums";
import { formatAmount, formatDate } from "@/lib/format";
import { projectToForm, useArchiveProject, useProject, useUpdateProject } from "./api";
import { ProjectFormDialog } from "./project-form-dialog";

/** PRJ-02/05/06: project details, hold/resume, archive, and the workflow the project follows. */
export function SettingsView() {
  const { projectId } = useParams<{ projectId: string }>();
  const router = useRouter();
  const { data: project, isLoading, error, refetch } = useProject(projectId);
  const update = useUpdateProject(projectId);
  const archive = useArchiveProject();
  const canEdit = useCan("project.edit");
  const canArchive = useCan("project.archive");
  const [editing, setEditing] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [confirmHold, setConfirmHold] = useState(false);

  if (error) return <ErrorState error={error} onRetry={() => refetch()} />;

  const toggleHold = async () => {
    if (!project) return;
    try {
      await update.mutateAsync({ ...projectToForm(project), isOnHold: !project.isOnHold });
      toast.success(project.isOnHold ? "Project resumed" : "Project put on hold");
    } catch {
      // Already reported by the mutation cache (toast); stay open so nothing is lost.
    }
  };

  return (
    <div className="pb-10">
      <PageHeader crumbs={[{ label: "Projects", href: "/projects" }, { label: project?.name ?? "…" }]} title="Project settings" />
      <div className="flex max-w-4xl flex-col gap-4 px-6">
        <Panel
          title="Details"
          icon={Icons.info}
          tone="blue"
          actions={
            canEdit && (
              <Button size="sm" onClick={() => setEditing(true)} disabled={!project || project.isArchived}>
                <Pencil aria-hidden /> Edit
              </Button>
            )
          }
          bodyClassName="px-4 py-2"
        >
          {isLoading || !project ? (
            <Skeleton className="my-2 h-40 w-full" />
          ) : (
            <dl className="grid gap-x-8 sm:grid-cols-2">
              <DetailRow label="Name">{project.name}</DetailRow>
              <DetailRow label="Client">{project.clientName}</DetailRow>
              <DetailRow label="Project lead">
                <span className="flex items-center gap-2">
                  <UserAvatar name={project.projectManagerName} id={project.projectManagerId} size="xs" />
                  {project.projectManagerName ?? "Unassigned"}
                </span>
              </DetailRow>
              <DetailRow label="Type">{ProjectType.label(project.projectType)}</DetailRow>
              <DetailRow label="Priority">{Priority.label(project.priority)}</DetailRow>
              <DetailRow label="Status">
                <span className="flex gap-1.5">
                  <StatusBadge status={project.status} />
                  {project.isOnHold && <Lozenge tone="amber">On hold</Lozenge>}
                  {project.isArchived && <Lozenge tone="muted">Archived</Lozenge>}
                </span>
              </DetailRow>
              <DetailRow label="Start">{formatDate(project.startDate)}</DetailRow>
              <DetailRow label="End">{formatDate(project.endDate)}</DetailRow>
              <DetailRow label="Budget">{formatAmount(project.budget)}</DetailRow>
              <DetailRow label="Consumed">{formatAmount(project.budgetConsumed)}</DetailRow>
            </dl>
          )}
        </Panel>

        <WorkflowPanel />

        {(canEdit || canArchive) && project && !project.isArchived && (
          <Panel title="Project state" icon={Icons.toggle} tone="amber" bodyClassName="divide-y divide-slate-100">
            {canEdit && (
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="text-[13px]">
                  <p className="font-medium text-slate-900">{project.isOnHold ? "Resume project" : "Put project on hold"}</p>
                  <p className="text-slate-500">
                    {project.isOnHold ? "The project goes back to its normal status." : "Flags the project as on hold on dashboards. Work items stay as they are."}
                  </p>
                </div>
                <Button onClick={() => (project.isOnHold ? toggleHold() : setConfirmHold(true))} loading={update.isPending}>
                  {project.isOnHold ? "Resume" : "Put on hold"}
                </Button>
              </div>
            )}
            {canArchive && (
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="text-[13px]">
                  <p className="font-medium text-slate-900">Archive project</p>
                  <p className="text-slate-500">Hides it from the project list and makes it read-only. Its history is kept.</p>
                </div>
                <Button variant="danger" onClick={() => setConfirmArchive(true)}>
                  Archive
                </Button>
              </div>
            )}
          </Panel>
        )}
      </div>

      {editing && project && <ProjectFormDialog project={project} onClose={() => setEditing(false)} />}
      <ConfirmDialog
        open={confirmHold}
        onOpenChange={setConfirmHold}
        title="Put this project on hold?"
        description="Dashboards will show it as on hold until someone resumes it."
        confirmLabel="Put on hold"
        danger={false}
        onConfirm={toggleHold}
      />
      <ConfirmDialog
        open={confirmArchive}
        onOpenChange={setConfirmArchive}
        title={`Archive ${project?.name ?? "project"}?`}
        description="It will be removed from the project list. You can still find it with “Show archived”."
        confirmLabel="Archive project"
        onConfirm={async () => {
          await archive.mutateAsync(projectId);
          toast.success("Project archived");
          router.push("/projects");
        }}
      />
    </div>
  );
}

function WorkflowPanel() {
  const { workflow, isLoading } = useWorkItemWorkflow();
  return (
    <Panel title={workflow ? `Workflow: ${workflow.name}` : "Workflow"} icon={Icons.workflow} tone="violet" bodyClassName="px-4 py-3">
      {isLoading ? (
        <Skeleton className="h-24 w-full" />
      ) : !workflow ? (
        <p className="text-[13px] text-slate-500">No active work item workflow. Every status change is allowed.</p>
      ) : (
        <>
          <p className="mb-3 text-[13px] text-slate-600">
            Work items in every project follow this workflow. Administrators can change it under Administration → Workflows.
          </p>
          <ul className="flex flex-col gap-1.5">
            {workflow.transitions.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-2 text-[13px]">
                <WorkItemStatusBadge status={t.fromStatus} />
                <ArrowRight className="size-3.5 text-slate-400" aria-label="to" />
                <WorkItemStatusBadge status={t.toStatus} />
                {t.requiresApproval && <Lozenge tone="amber">Needs approval</Lozenge>}
                {t.allowedRole && (
                  <span className="flex items-center gap-1 text-xs text-slate-500">
                    <Lock className="size-3" aria-hidden /> {UserRole.label(t.allowedRole)} only
                  </span>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </Panel>
  );
}
