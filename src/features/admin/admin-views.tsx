"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { format, isValid, parseISO } from "date-fns";
import { ArrowRight, KeyRound, MoreHorizontal, Pencil, Plug, Plus, Trash2, UserCheck, UserX } from "lucide-react";
import { useCallback, useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { DataTable } from "@/components/data-table/data-table";
import { Lozenge, UserAvatar, WorkItemStatusBadge } from "@/components/shared/indicators";
import { ConfirmDialog, PageHeader, Panel, Meta } from "@/components/shared/page";
import { EmptyState, ErrorState, LimitationNote, TableSkeleton } from "@/components/shared/states";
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
import { useCan, useSession } from "@/features/auth/session-context";
import { describeActivity } from "@/features/dashboards/home-view";
import { CountTabs, SearchBox } from "@/features/governance/shared";
import { useDeleteUser, useSetUserStatus, useUserMap, useUsers } from "@/features/users/api";
import { useWorkflows, useWorkItemWorkflow } from "@/features/work-items/api";
import { toPlainText } from "@/lib/rich-text";
import { Icons } from "@/lib/ui/icons";
import { IntegrationType, standardStatusOptions, UserRole } from "@/lib/api/enums";
import type { ActivityLog, Integration, User } from "@/lib/api/types";
import type { Capability } from "@/lib/auth/capabilities";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ResetPasswordDialog, UserDialog } from "./user-dialogs";
import { useAuditLog, useCreateWorkflow, useIntegrations, usePermissions, useSaveIntegration, useSavePermission, type PermissionFlags } from "./api";

type RoleName = keyof typeof UserRole.def;

/** Hides admin screens from other roles. The API enforces the same rule; this only avoids a wall of 403s. */
function AdminGate({ cap, children }: { cap: Capability; children: ReactNode }) {
  const allowed = useCan(cap);
  if (!allowed) {
    return (
      <div className="px-6 py-10">
        <EmptyState icon={Icons.lock} title="Administrators only" description="Ask an administrator if you need access to this page." />
      </div>
    );
  }
  return <>{children}</>;
}

/* ---------------------------------- Users ---------------------------------- */

export function UsersAdminView() {
  return (
    <AdminGate cap="admin.users">
      <UsersAdmin />
    </AdminGate>
  );
}

function UsersAdmin() {
  const { data, isLoading, error, refetch } = useUsers();
  const remove = useDeleteUser();
  const setStatus = useSetUserStatus();
  const me = useSession();
  const [q, setQ] = useState("");
  const [role, setRole] = useState("");
  const [status, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [deleting, setDeleting] = useState<User | null>(null);
  const [deactivating, setDeactivating] = useState<User | null>(null);
  const [editing, setEditing] = useState<User | "new" | null>(null);
  const [resetting, setResetting] = useState<User | null>(null);

  // Mirrors the server's guard so the option is disabled up front instead of failing after a click.
  const activeAdmins = (data ?? []).filter((u) => u.role === "Administrator" && u.isActive).length;
  const deactivateBlocked = useCallback(
    (u: User) =>
      u.id === me.id
        ? "You can't deactivate your own account."
        : u.role === "Administrator" && activeAdmins <= 1
          ? "This is the last active administrator."
          : null,
    [me.id, activeAdmins],
  );
  const deleteBlocked = useCallback(
    (u: User) => (u.role === "Administrator" && u.isActive && activeAdmins <= 1 ? "This is the last active administrator." : null),
    [activeAdmins],
  );

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (data ?? [])
      .filter(
        (u) =>
          (!role || u.role === role) &&
          (status === "all" || (status === "active") === u.isActive) &&
          (!needle || u.fullName.toLowerCase().includes(needle) || u.userName.toLowerCase().includes(needle) || u.email.toLowerCase().includes(needle)),
      )
      // Active people first, then by name.
      .sort((a, b) => Number(b.isActive) - Number(a.isActive) || a.fullName.localeCompare(b.fullName));
  }, [data, q, role, status]);

  const counts = {
    all: data?.length ?? 0,
    active: (data ?? []).filter((u) => u.isActive).length,
    inactive: (data ?? []).filter((u) => !u.isActive).length,
  };

  const setUserStatus = setStatus.mutate;
  const activate = useCallback(
    (u: User) => setUserStatus({ id: u.id, isActive: true }, { onSuccess: () => toast.success(`${u.fullName} can sign in again`) }),
    [setUserStatus],
  );
  const columns = useUserColumns({
    meId: me.id,
    deactivateBlocked,
    deleteBlocked,
    onEdit: setEditing,
    onResetPassword: setResetting,
    onActivate: activate,
    onDeactivate: setDeactivating,
    onDelete: setDeleting,
  });

  return (
    <div className="pb-10">
      <PageHeader
        crumbs={[{ label: "Administration" }]}
        title="Users"
        actions={
          <Button variant="primary" onClick={() => setEditing("new")}>
            <Plus aria-hidden /> Add user
          </Button>
        }
      />
      <div className="px-6">
        <CountTabs
          value={status}
          onChange={setStatusFilter}
          tabs={[
            { key: "all", label: "All", count: counts.all },
            { key: "active", label: "Active", count: counts.active },
            { key: "inactive", label: "Deactivated", count: counts.inactive },
          ]}
        />
        <div className="flex flex-wrap items-center gap-3 py-3">
          <SearchBox value={q} onChange={setQ} placeholder="Search name, username or email" />
          <Select aria-label="Role" value={role} onChange={(e) => setRole(e.target.value)} className="w-auto min-w-40">
            <option value="">All roles</option>
            {UserRole.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        </div>
        {error ? (
          <div className="rounded-card border border-line bg-surface">
            <ErrorState error={error} onRetry={() => refetch()} />
          </div>
        ) : isLoading ? (
          <div className="rounded-card border border-line bg-surface">
            <TableSkeleton rows={6} cols={4} />
          </div>
        ) : (
          <DataTable
            tableId="admin-users"
            label="Users"
            data={rows}
            columns={columns}
            getRowId={(u) => u.id}
            selectable
            exportName="users"
            empty={<EmptyState title={status === "inactive" && !q && !role ? "No deactivated users" : "No users match"} />}
          />
        )}
        <LimitationNote className="mt-3">
          Deactivated users can&apos;t sign in and no longer appear in assignee or owner lists; their history stays. Someone already signed in keeps
          access until their session ends (up to 8 hours); role changes and password resets also apply from their next sign-in. New users get the
          password you set here. There are no email invites yet, so send it to them privately.
        </LimitationNote>
      </div>
      {editing && <UserDialog user={editing === "new" ? undefined : editing} users={data ?? []} meId={me.id} onClose={() => setEditing(null)} />}
      {resetting && <ResetPasswordDialog user={resetting} isMe={resetting.id === me.id} onClose={() => setResetting(null)} />}
      <ConfirmDialog
        open={!!deactivating}
        onOpenChange={(o) => !o && setDeactivating(null)}
        title={`Deactivate ${deactivating?.fullName ?? "user"}?`}
        description="They won't be able to sign in, and they'll be removed from assignee lists. Their work items, comments and history stay as they are. You can activate them again at any time."
        confirmLabel="Deactivate"
        onConfirm={async () => {
          if (!deactivating) return;
          await setStatus.mutateAsync({ id: deactivating.id, isActive: false });
          toast.success(`${deactivating.fullName} deactivated`);
        }}
      />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.fullName ?? "user"}?`}
        description="This removes the account permanently. To stop someone signing in but keep the account, deactivate them instead."
        confirmLabel="Delete user"
        onConfirm={async () => {
          if (!deleting) return;
          await remove.mutateAsync(deleting.id);
          toast.success(`${deleting.fullName} deleted`);
        }}
      />
    </div>
  );
}

const roleRank = new Map<string, number>(UserRole.names.map((r, i) => [r, i]));

/** Users table columns. Rows arrive with active people first, then by name. */
function useUserColumns({
  meId,
  deactivateBlocked,
  deleteBlocked,
  onEdit,
  onResetPassword,
  onActivate,
  onDeactivate,
  onDelete,
}: {
  meId: string;
  deactivateBlocked: (u: User) => string | null;
  deleteBlocked: (u: User) => string | null;
  onEdit: (u: User) => void;
  onResetPassword: (u: User) => void;
  onActivate: (u: User) => void;
  onDeactivate: (u: User) => void;
  onDelete: (u: User) => void;
}): ColumnDef<User, unknown>[] {
  return useMemo<ColumnDef<User, unknown>[]>(
    () => [
      {
        id: "name",
        header: "Name",
        size: 280,
        accessorFn: (u) => u.fullName,
        sortingFn: "text",
        cell: ({ row }) => {
          const u = row.original;
          return (
            <div className={cn("flex items-center gap-2.5", !u.isActive && "opacity-60")}>
              <UserAvatar name={u.fullName} id={u.id} size="md" />
              <div className="min-w-0">
                <p className="truncate font-medium text-slate-900">
                  {u.fullName}
                  {u.id === meId && <span className="ml-1.5 text-xs font-normal text-slate-500">(you)</span>}
                </p>
                <p className="truncate text-xs text-slate-500">{u.userName}</p>
              </div>
            </div>
          );
        },
        meta: { label: "Name", grow: true },
      },
      {
        id: "email",
        header: "Email",
        size: 260,
        accessorFn: (u) => u.email,
        sortingFn: "text",
        cell: ({ row }) => <span className={cn("text-slate-700", !row.original.isActive && "text-slate-500")}>{row.original.email}</span>,
        meta: { label: "Email" },
      },
      {
        id: "role",
        header: "Role",
        size: 160,
        accessorFn: (u) => u.role,
        sortingFn: (a, b) => (roleRank.get(a.original.role) ?? 0) - (roleRank.get(b.original.role) ?? 0),
        cell: ({ row }) => (
          <span className={cn("text-slate-700", !row.original.isActive && "text-slate-500")}>{UserRole.label(row.original.role)}</span>
        ),
        meta: { label: "Role", csv: (u) => UserRole.label(u.role) },
      },
      {
        id: "status",
        header: "Status",
        size: 120,
        accessorFn: (u) => (u.isActive ? 1 : 0),
        sortingFn: "basic",
        cell: ({ row }) => (row.original.isActive ? <Lozenge tone="green">Active</Lozenge> : <Lozenge tone="muted">Deactivated</Lozenge>),
        meta: { label: "Status", csv: (u) => (u.isActive ? "Active" : "Deactivated") },
      },
      {
        id: "userName",
        header: "Username",
        size: 160,
        accessorFn: (u) => u.userName,
        sortingFn: "text",
        cell: ({ row }) => <span className="text-slate-700">{row.original.userName}</span>,
        meta: { label: "Username", defaultHidden: true },
      },
      {
        id: "actions",
        header: () => <span className="sr-only">Actions</span>,
        size: 48,
        enableSorting: false,
        enableHiding: false,
        enableResizing: false,
        cell: ({ row }) => {
          const u = row.original;
          const isMe = u.id === meId;
          const blocked = isMe ? null : deactivateBlocked(u);
          const delBlocked = deleteBlocked(u);
          return (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="icon-sm" variant="ghost" aria-label={`Actions for ${u.fullName}`}>
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuItem onSelect={() => onEdit(u)}>
                  <Pencil /> Edit details
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => onResetPassword(u)}>
                  <KeyRound /> {isMe ? "Change password" : "Reset password"}
                </DropdownMenuItem>
                {!isMe && (
                  <>
                    <DropdownMenuSeparator />
                    {u.isActive ? (
                      <DropdownMenuItem disabled={!!blocked} onSelect={() => onDeactivate(u)}>
                        <UserX /> Deactivate
                      </DropdownMenuItem>
                    ) : (
                      <DropdownMenuItem onSelect={() => onActivate(u)}>
                        <UserCheck /> Activate
                      </DropdownMenuItem>
                    )}
                    {blocked && u.isActive && <p className="px-2 pb-1 text-xs text-slate-500">{blocked}</p>}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem danger disabled={!!delBlocked} onSelect={() => onDelete(u)}>
                      <Trash2 /> Delete
                    </DropdownMenuItem>
                    {delBlocked && <p className="px-2 pb-1 text-xs text-slate-500">{delBlocked}</p>}
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          );
        },
        meta: { label: "Actions", csv: () => "", actions: true },
      },
    ],
    [meId, deactivateBlocked, deleteBlocked, onEdit, onResetPassword, onActivate, onDeactivate, onDelete],
  );
}

/* ------------------------------- Permissions ------------------------------- */

const FLAGS: { key: keyof PermissionFlags; label: string }[] = [
  { key: "canView", label: "View" },
  { key: "canCreate", label: "Create" },
  { key: "canEdit", label: "Edit" },
  { key: "canDelete", label: "Delete" },
  { key: "canApprove", label: "Approve" },
];
const DEFAULT_RESOURCES = ["Project", "WorkItem", "Sprint", "Risk", "Issue", "Document", "ChangeRequest", "Approval"];

export function PermissionsAdminView() {
  return (
    <AdminGate cap="admin.permissions">
      <PermissionsAdmin />
    </AdminGate>
  );
}

function PermissionsAdmin() {
  const { data, isLoading, error, refetch } = usePermissions();
  const save = useSavePermission();
  const [role, setRole] = useState<RoleName>("ProjectManager");
  const resources = useMemo(() => [...new Set([...DEFAULT_RESOURCES, ...(data ?? []).map((p) => p.resource)])], [data]);

  const row = (resource: string) => data?.find((p) => p.role === role && p.resource === resource);
  const toggle = (resource: string, key: keyof PermissionFlags, value: boolean) => {
    const cur = row(resource);
    const flags: PermissionFlags = {
      canView: cur?.canView ?? false,
      canCreate: cur?.canCreate ?? false,
      canEdit: cur?.canEdit ?? false,
      canDelete: cur?.canDelete ?? false,
      canApprove: cur?.canApprove ?? false,
      [key]: value,
    };
    // Any write permission implies view; turning view off clears the rest.
    if (key !== "canView" && value) flags.canView = true;
    if (key === "canView" && !value) Object.assign(flags, { canCreate: false, canEdit: false, canDelete: false, canApprove: false });
    save.mutate({ role, resource, ...flags });
  };

  return (
    <div className="pb-10">
      <PageHeader crumbs={[{ label: "Administration" }]} title="Roles & permissions" />
      <div className="max-w-4xl px-6">
        <CountTabs
          value={role}
          onChange={setRole}
          tabs={UserRole.options.map((o) => ({ key: o.value, label: o.label, count: (data ?? []).filter((p) => p.role === o.value).length }))}
        />
        <div className="mt-3 overflow-hidden rounded-card border border-line bg-surface">
          {error ? (
            <ErrorState error={error} onRetry={() => refetch()} />
          ) : isLoading ? (
            <TableSkeleton rows={8} cols={6} />
          ) : (
            <table className="w-full text-[13px]">
              <caption className="sr-only">Permissions for {UserRole.label(role)}</caption>
              <thead className="border-b border-line bg-slate-50/60 text-xs text-slate-500">
                <tr>
                  <th scope="col" className="px-4 py-2 text-left font-medium">Area</th>
                  {FLAGS.map((f) => (
                    <th key={f.key} scope="col" className="w-20 px-3 py-2 text-center font-medium">
                      {f.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {resources.map((res) => {
                  const r = row(res);
                  const locked = role === "Administrator";
                  return (
                    <tr key={res} className="border-b border-slate-100 last:border-b-0">
                      <th scope="row" className="px-4 py-2 text-left font-medium text-slate-800">
                        {res.replace(/([a-z])([A-Z])/g, "$1 $2")}
                      </th>
                      {FLAGS.map((f) => (
                        <td key={f.key} className="px-3 py-2 text-center">
                          <Checkbox
                            checked={locked ? true : !!r?.[f.key]}
                            disabled={locked}
                            onChange={(e) => toggle(res, f.key, e.target.checked)}
                            aria-label={`${UserRole.label(role)} can ${f.label.toLowerCase()} ${res}`}
                          />
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
        <LimitationNote className="mt-3">
          {role === "Administrator" ? "Administrators always have full access. " : ""}
          These settings are saved on the server, but the API doesn&apos;t check them on every request yet. Screens in this app follow the role rules in the BRD.
        </LimitationNote>
      </div>
    </div>
  );
}

/* -------------------------------- Workflows -------------------------------- */

export function WorkflowsAdminView() {
  return (
    <AdminGate cap="admin.workflows">
      <WorkflowsAdmin />
    </AdminGate>
  );
}

function WorkflowsAdmin() {
  const { data, isLoading, error, refetch } = useWorkflows();
  const { workflow: current } = useWorkItemWorkflow();
  const [creating, setCreating] = useState(false);

  return (
    <div className="pb-10">
      <PageHeader
        crumbs={[{ label: "Administration" }]}
        title="Workflows"
        actions={
          <Button variant="primary" onClick={() => setCreating(true)}>
            <Plus aria-hidden /> New workflow
          </Button>
        }
      />
      <div className="flex max-w-4xl flex-col gap-4 px-6">
        {error ? (
          <ErrorState error={error} onRetry={() => refetch()} />
        ) : isLoading ? (
          <TableSkeleton rows={4} cols={3} />
        ) : !data?.length ? (
          <div className="rounded-card border border-line bg-surface">
            <EmptyState icon={Icons.workflow} title="No workflows" description="Without one, any status change is allowed." />
          </div>
        ) : (
          data.map((w) => (
            <Panel
              key={w.id}
              title={
                <span className="flex items-center gap-2">
                  {w.name}
                  {w.id === current?.id && <Lozenge tone="green">In use</Lozenge>}
                  {w.isDefault && <Lozenge tone="blue">Default</Lozenge>}
                  {!w.isActive && <Lozenge tone="muted">Inactive</Lozenge>}
                </span>
              }
              actions={<span className="text-xs text-slate-500">{w.entityType}</span>}
              bodyClassName="px-4 py-3"
            >
              <ul className="flex flex-col gap-1.5">
                {w.transitions.map((t) => (
                  <li key={t.id} className="flex flex-wrap items-center gap-2 text-[13px]">
                    <WorkItemStatusBadge status={t.fromStatus} />
                    <ArrowRight className="size-3.5 text-slate-400" aria-label="to" />
                    <WorkItemStatusBadge status={t.toStatus} />
                    {t.requiresApproval && <Lozenge tone="amber">Needs approval</Lozenge>}
                    {t.allowedRole && <span className="text-xs text-slate-500">{UserRole.label(t.allowedRole)} only</span>}
                  </li>
                ))}
              </ul>
            </Panel>
          ))
        )}
        <LimitationNote>Workflows can be created but not edited or removed; the API only supports adding them. The board uses the default active workflow.</LimitationNote>
      </div>
      {creating && <WorkflowDialog seed={current?.transitions ?? []} onClose={() => setCreating(false)} />}
    </div>
  );
}

interface DraftTransition {
  key: number;
  fromStatus: string;
  toStatus: string;
  requiresApproval: boolean;
  allowedRole: RoleName | "";
}

function WorkflowDialog({
  seed,
  onClose,
}: {
  seed: { fromStatus: string; toStatus: string; requiresApproval: boolean; allowedRole: string | null }[];
  onClose: () => void;
}) {
  const create = useCreateWorkflow();
  const [name, setName] = useState("");
  const [isDefault, setIsDefault] = useState(true);
  const [rows, setRows] = useState<DraftTransition[]>(() =>
    seed.map((t, i) => ({ key: i, fromStatus: t.fromStatus, toStatus: t.toStatus, requiresApproval: t.requiresApproval, allowedRole: (t.allowedRole as RoleName) ?? "" })),
  );
  const [err, setErr] = useState<string | null>(null);

  const update = (key: number, patch: Partial<DraftTransition>) => setRows((r) => r.map((x) => (x.key === key ? { ...x, ...patch } : x)));

  const submit = async () => {
    const pairs = rows.map((r) => `${r.fromStatus}>${r.toStatus}`);
    const problem = !name.trim()
      ? "Name the workflow"
      : rows.length === 0
        ? "Add at least one transition"
        : rows.some((r) => r.fromStatus === r.toStatus)
          ? "A transition must go to a different status"
          : new Set(pairs).size !== pairs.length
            ? "Each transition can only be listed once"
            : null;
    setErr(problem);
    if (problem) return;
    try {
      await create.mutateAsync({
        name: name.trim(),
        isDefault,
        transitions: rows.map((r) => ({ fromStatus: r.fromStatus, toStatus: r.toStatus, requiresApproval: r.requiresApproval, allowedRole: r.allowedRole || null })),
      });
      toast.success(`Workflow "${name.trim()}" created`);
      onClose();
    } catch {
      // Already reported by the mutation cache (toast); stay open so nothing is lost.
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        size="xl"
        title="New workflow"
        description="Starts from the workflow in use. Adjust the transitions, then save."
        footer={
          <>
            {err && <p className="mr-auto text-[13px] text-red-600">{err}</p>}
            <Button onClick={onClose}>Cancel</Button>
            <Button variant="primary" onClick={submit} loading={create.isPending}>
              Create workflow
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-end gap-4">
            <Field label="Name" htmlFor="wf-name" required className="min-w-64 flex-1">
              <Input id="wf-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <label className="flex h-8 items-center gap-2 text-[13px] text-slate-700">
              <Checkbox checked={isDefault} onChange={(e) => setIsDefault(e.target.checked)} /> Make this the default
            </label>
          </div>
          <table className="w-full text-[13px]">
            <thead className="text-left text-xs text-slate-500">
              <tr>
                <th className="pb-1 font-medium">From</th>
                <th className="pb-1 font-medium">To</th>
                <th className="pb-1 font-medium">Needs approval</th>
                <th className="pb-1 font-medium">Only this role</th>
                <th className="w-8" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key}>
                  {(["fromStatus", "toStatus"] as const).map((k) => (
                    <td key={k} className="py-1 pr-2">
                      <Select aria-label={k === "fromStatus" ? "From status" : "To status"} value={r[k]} onChange={(e) => update(r.key, { [k]: e.target.value })}>
                        {standardStatusOptions.map((o) => (
                          <option key={o.value} value={o.value}>
                            {o.label}
                          </option>
                        ))}
                      </Select>
                    </td>
                  ))}
                  <td className="py-1 pr-2">
                    <Checkbox checked={r.requiresApproval} onChange={(e) => update(r.key, { requiresApproval: e.target.checked })} aria-label="Needs approval" />
                  </td>
                  <td className="py-1 pr-2">
                    <Select aria-label="Allowed role" value={r.allowedRole} onChange={(e) => update(r.key, { allowedRole: e.target.value as RoleName | "" })}>
                      <option value="">Anyone</option>
                      {UserRole.options.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </Select>
                  </td>
                  <td className="py-1">
                    <Button size="icon-sm" variant="ghost" aria-label="Remove transition" onClick={() => setRows((x) => x.filter((y) => y.key !== r.key))}>
                      <Trash2 />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <Button
            size="sm"
            className="self-start"
            onClick={() => setRows((x) => [...x, { key: Date.now(), fromStatus: "New", toStatus: "InProgress", requiresApproval: false, allowedRole: "" }])}
          >
            <Plus aria-hidden /> Add transition
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------- Integrations ------------------------------ */

export function IntegrationsAdminView() {
  return (
    <AdminGate cap="admin.integrations">
      <IntegrationsAdmin />
    </AdminGate>
  );
}

function IntegrationsAdmin() {
  const { data, isLoading, error, refetch } = useIntegrations();
  const save = useSaveIntegration();
  const [editing, setEditing] = useState<Integration | null>(null);

  const toggle = (i: Integration) =>
    save.mutate(
      { integrationType: i.integrationType as keyof typeof IntegrationType.def, name: i.name, isEnabled: !i.isEnabled, configJson: i.configJson },
      { onSuccess: () => toast.success(`${i.name} ${i.isEnabled ? "turned off" : "turned on"}`) },
    );

  return (
    <div className="pb-10">
      <PageHeader crumbs={[{ label: "Administration" }]} title="Integrations" />
      <div className="max-w-4xl px-6">
        <div className="overflow-hidden rounded-card border border-line bg-surface">
          {error ? (
            <ErrorState error={error} onRetry={() => refetch()} />
          ) : isLoading ? (
            <TableSkeleton rows={6} cols={3} />
          ) : !data?.length ? (
            <EmptyState icon={Icons.plug} title="No integrations configured" />
          ) : (
            <ul>
              {data.map((i) => (
                <li key={i.id} className="flex items-center gap-4 border-b border-slate-100 px-4 py-3 last:border-b-0">
                  <Plug className="size-5 shrink-0 text-slate-400" aria-hidden />
                  <div className="min-w-0 flex-1 text-[13px]">
                    <p className="font-medium text-slate-900">{i.name}</p>
                    <p className="text-xs text-slate-500">
                      <Meta>
                        <span>{IntegrationType.label(i.integrationType)}</span>
                        <span>{i.status === "FutureReady" ? "Not connected yet" : i.status}</span>
                      </Meta>
                    </p>
                  </div>
                  <Button size="sm" variant="ghost" onClick={() => setEditing(i)}>
                    Configure
                  </Button>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={i.isEnabled}
                    aria-label={`${i.name} enabled`}
                    onClick={() => toggle(i)}
                    className={cn("relative h-5 w-9 shrink-0 rounded-full transition-colors", i.isEnabled ? "bg-brand-blue" : "bg-slate-300")}
                  >
                    <span className={cn("absolute top-0.5 size-4 rounded-full bg-white shadow transition-[left]", i.isEnabled ? "left-[18px]" : "left-0.5")} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <LimitationNote className="mt-3">Turning an integration on stores the setting. Whether messages are actually sent depends on the server&apos;s connector setup.</LimitationNote>
      </div>
      {editing && <IntegrationDialog integration={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function IntegrationDialog({ integration, onClose }: { integration: Integration; onClose: () => void }) {
  const save = useSaveIntegration();
  const [name, setName] = useState(integration.name);
  const [config, setConfig] = useState(integration.configJson ?? "");
  const [err, setErr] = useState<string | undefined>();

  const submit = async () => {
    if (config.trim()) {
      try {
        JSON.parse(config);
      } catch {
        setErr("This isn't valid JSON");
        return;
      }
    }
    try {
      await save.mutateAsync({
        integrationType: integration.integrationType as keyof typeof IntegrationType.def,
        name: name.trim() || integration.name,
        isEnabled: integration.isEnabled,
        configJson: config.trim() || null,
      });
      toast.success(`${name} saved`);
      onClose();
    } catch {
      // Already reported by the mutation cache (toast); stay open so nothing is lost.
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        size="lg"
        title={`Configure ${integration.name}`}
        footer={
          <>
            <Button onClick={onClose}>Cancel</Button>
            <Button variant="primary" onClick={submit} loading={save.isPending}>
              Save
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Field label="Display name" htmlFor="ig-name">
            <Input id="ig-name" value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Settings (JSON)" htmlFor="ig-config" error={err} hint="Webhook URLs and keys are stored on the server. Only administrators can see them.">
            <Textarea id="ig-config" rows={8} value={config} onChange={(e) => setConfig(e.target.value)} className="font-mono text-xs" spellCheck={false} />
          </Field>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/* -------------------------------- Audit log -------------------------------- */

const AUDIT_TYPES = ["WorkItem", "TaskComment", "Document", "TaskAttachment", "Approval", "Project", "Sprint", "Risk", "Issue", "ChangeRequest", "Backlog"];

/** Local date and time for CSV, matching what the table shows. */
function csvDateTime(value: string) {
  const d = parseISO(value);
  return isValid(d) ? format(d, "yyyy-MM-dd HH:mm:ss") : value;
}

/** Audit log columns. The server returns the newest entries first. */
function useAuditColumns(users: Map<string, User>): ColumnDef<ActivityLog, unknown>[] {
  return useMemo<ColumnDef<ActivityLog, unknown>[]>(
    () => [
      {
        id: "when",
        header: "When",
        size: 168,
        accessorFn: (a) => a.createdAt,
        sortingFn: "text",
        sortDescFirst: true,
        cell: ({ row }) => <span className="tabular-nums text-slate-600">{formatDateTime(row.original.createdAt)}</span>,
        meta: { label: "When", csv: (a) => csvDateTime(a.createdAt) },
      },
      {
        id: "who",
        header: "Who",
        size: 176,
        accessorFn: (a) => (a.userId && users.get(a.userId)?.fullName) || "System",
        sortingFn: "text",
        cell: ({ getValue }) => <span className="text-slate-900">{getValue() as string}</span>,
        meta: { label: "Who" },
      },
      {
        id: "what",
        header: "What",
        size: 240,
        accessorFn: (a) => describeActivity(a.entityType, a.action),
        sortingFn: "text",
        cell: ({ getValue }) => <span className="text-slate-700">{getValue() as string}</span>,
        meta: { label: "What" },
      },
      {
        id: "details",
        header: "Details",
        size: 280,
        accessorFn: (a) => toPlainText(a.details),
        sortingFn: "text",
        // Rows stay one line so long logs scroll smoothly; the full text is on hover and in the CSV.
        cell: ({ row }) => (
          <span className="text-slate-600" title={toPlainText(row.original.details) || undefined}>
            {toPlainText(row.original.details)}
          </span>
        ),
        meta: { label: "Details", grow: true },
      },
      {
        id: "entityId",
        header: "Record id",
        size: 296,
        accessorFn: (a) => a.entityId ?? "",
        sortingFn: "text",
        cell: ({ row }) => <span className="font-medium tabular-nums text-xs text-slate-500">{row.original.entityId ?? ""}</span>,
        meta: { label: "Record id", defaultHidden: true },
      },
    ],
    [users],
  );
}

export function AuditAdminView() {
  return (
    <AdminGate cap="admin.audit">
      <AuditAdmin />
    </AdminGate>
  );
}

function AuditAdmin() {
  const [entity, setEntity] = useState("");
  const [take, setTake] = useState(100);
  const { data, isLoading, error, refetch, isFetching } = useAuditLog(entity, take);
  const users = useUserMap();
  const columns = useAuditColumns(users);

  return (
    <div className="pb-10">
      <PageHeader crumbs={[{ label: "Administration" }]} title="Audit log" />
      <div className="px-6">
        <div className="pb-3">
          <Select aria-label="Entity type" value={entity} onChange={(e) => setEntity(e.target.value)} className="w-auto min-w-44">
            <option value="">All records</option>
            {AUDIT_TYPES.map((t) => (
              <option key={t} value={t}>
                {t.replace(/([a-z])([A-Z])/g, "$1 $2")}
              </option>
            ))}
          </Select>
        </div>
        {error ? (
          <div className="rounded-card border border-line bg-surface">
            <ErrorState error={error} onRetry={() => refetch()} />
          </div>
        ) : isLoading ? (
          <div className="rounded-card border border-line bg-surface">
            <TableSkeleton rows={10} cols={4} />
          </div>
        ) : (
          <DataTable
            tableId="audit-log"
            label="Audit log"
            data={data ?? []}
            columns={columns}
            getRowId={(a) => a.id}
            selectable
            exportName="audit-log"
            empty={<EmptyState title="No audit entries" />}
            footer={
              data && data.length >= take ? (
                <div className="text-center">
                  <Button size="sm" variant="ghost" onClick={() => setTake((t) => t + 100)} loading={isFetching}>
                    Load older entries
                  </Button>
                </div>
              ) : undefined
            }
          />
        )}
      </div>
    </div>
  );
}
