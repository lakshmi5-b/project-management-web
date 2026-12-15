"use client";

import { Plus, Trash2 } from "lucide-react";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { UserAvatar } from "@/components/shared/indicators";
import { ConfirmDialog, PageHeader } from "@/components/shared/page";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/form-controls";
import { Tooltip } from "@/components/ui/overlays";
import { useSession } from "@/features/auth/session-context";
import { UserRole } from "@/lib/api/enums";
import type { Project, ProjectMember } from "@/lib/api/types";
import { formatDate } from "@/lib/format";
import { Icons } from "@/lib/ui/icons";
import {
  PROJECT_ROLES,
  useChangeMemberRole,
  useProject,
  useProjectMembers,
  useRemoveMember,
  type ProjectRoleName,
} from "./api";
import { AllocateDialog } from "./allocate-dialog";

/**
 * Who may manage members, mirroring the API: an Administrator, or a project manager of this project
 * (its named manager, or a member holding the ProjectManager project role).
 */
export function canManageMembers(
  me: { id: string; role: string },
  project: Pick<Project, "projectManagerId"> | undefined,
  members: ProjectMember[] | undefined,
) {
  if (me.role === "Administrator") return true;
  if (me.role !== "ProjectManager" || !project) return false;
  if (project.projectManagerId === me.id) return true;
  return !!members?.some((m) => m.userId === me.id && m.projectRole === "ProjectManager");
}

/** PRJ: the people assigned to a project. Only members (plus Administrators and HR) can open it. */
export function MembersView() {
  const { projectId } = useParams<{ projectId: string }>();
  const me = useSession();
  const { data: project } = useProject(projectId);
  const { data: members, isLoading, error, refetch } = useProjectMembers(projectId);
  const canManage = canManageMembers(me, project, members);
  const changeRole = useChangeMemberRole(projectId);
  const remove = useRemoveMember(projectId);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<ProjectMember | null>(null);

  const rows = useMemo(
    () =>
      [...(members ?? [])].sort(
        (a, b) =>
          PROJECT_ROLES.indexOf(a.projectRole as ProjectRoleName) - PROJECT_ROLES.indexOf(b.projectRole as ProjectRoleName) ||
          a.fullName.localeCompare(b.fullName),
      ),
    [members],
  );

  return (
    <div className="pb-10">
      <PageHeader
        crumbs={[{ label: "Projects", href: "/projects" }, { label: project?.name ?? "…" }]}
        title="Members"
        actions={
          canManage && (
            <Button variant="primary" onClick={() => setAdding(true)}>
              <Plus aria-hidden /> Allocate resources
            </Button>
          )
        }
      />
      <div className="px-6">
        <p className="mb-3 text-[13px] text-slate-500">
          Only the people listed here can open this project. Administrators and HR can see every project.
        </p>
        <div className="overflow-hidden rounded-card border border-line bg-surface">
          {error ? (
            <ErrorState error={error} onRetry={() => refetch()} />
          ) : isLoading ? (
            <TableSkeleton rows={5} cols={5} />
          ) : !rows.length ? (
            <EmptyState
              icon={Icons.users}
              title="No members yet"
              description={canManage ? "Add the people who work on this project." : "A project manager hasn't added anyone yet."}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-[13px]">
                <thead className="border-b border-line bg-slate-50/60 text-left text-xs text-slate-500">
                  <tr>
                    <th scope="col" className="px-4 py-2 font-medium">Person</th>
                    <th scope="col" className="w-48 px-3 py-2 font-medium">Project role</th>
                    <th scope="col" className="w-40 px-3 py-2 font-medium">Account role</th>
                    <th scope="col" className="w-32 px-3 py-2 font-medium">Added</th>
                    {canManage && (
                      <th scope="col" className="w-12 px-2 py-2">
                        <span className="sr-only">Actions</span>
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((m) => {
                    const isPm = project?.projectManagerId === m.userId;
                    return (
                      <tr key={m.id} className="border-b border-slate-100 last:border-0">
                        <td className="px-4 py-2">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <UserAvatar name={m.fullName} id={m.userId} size="sm" />
                            <div className="min-w-0">
                              <p className="truncate font-medium text-ink">
                                {m.fullName || m.userName}
                                {m.userId === me.id && <span className="ml-1.5 font-normal text-slate-500">(you)</span>}
                              </p>
                              <p className="truncate text-xs text-slate-500">{m.email}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2">
                          {canManage && !isPm ? (
                            <Select
                              aria-label={`Project role for ${m.fullName}`}
                              value={m.projectRole}
                              className="w-44"
                              onChange={(e) => {
                                const projectRole = e.target.value as ProjectRoleName;
                                if (projectRole === m.projectRole) return;
                                changeRole.mutate(
                                  { userId: m.userId, projectRole },
                                  { onSuccess: () => toast.success(`${m.fullName} is now ${UserRole.label(projectRole)}`) },
                                );
                              }}
                            >
                              {PROJECT_ROLES.map((r) => (
                                <option key={r} value={r}>
                                  {UserRole.label(r)}
                                </option>
                              ))}
                            </Select>
                          ) : (
                            <span className="text-slate-700">
                              {UserRole.label(m.projectRole)}
                              {isPm && <span className="ml-1.5 text-xs text-slate-500">· owner</span>}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-slate-600">{UserRole.label(m.globalRole)}</td>
                        <td className="px-3 py-2 tabular-nums text-slate-600">{formatDate(m.assignedAt)}</td>
                        {canManage && (
                          <td className="px-2 py-2 text-center">
                            <Tooltip
                              content={
                                isPm ? "The project manager can't be removed. Change the manager in Project settings first." : "Remove from project"
                              }
                            >
                              {/* span keeps the tooltip working on the disabled button */}
                              <span className="inline-flex">
                                <Button
                                  size="icon-sm"
                                  variant="ghost"
                                  disabled={isPm}
                                  aria-label={`Remove ${m.fullName}`}
                                  onClick={() => setRemoving(m)}
                                >
                                  <Trash2 />
                                </Button>
                              </span>
                            </Tooltip>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {adding && <AllocateDialog project={{ id: projectId, name: project?.name ?? "this project" }} onClose={() => setAdding(false)} />}
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={`Remove ${removing?.fullName ?? "member"}?`}
        description="They lose access to this project straight away. Their work items, comments and history are kept."
        confirmLabel="Remove"
        onConfirm={async () => {
          if (!removing) return;
          await remove.mutateAsync(removing.userId);
          toast.success(`${removing.fullName} removed from the project`);
        }}
      />
    </div>
  );
}
