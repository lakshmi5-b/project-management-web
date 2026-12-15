import type { RoleName } from "@/lib/api/enums";

/**
 * Role → UI capability map (BRD §5). PRESENTATION ONLY: decides which buttons and menus a role sees.
 *
 * Where the backend has a role gate ([Authorize(Roles = ...)] on the controller action), the
 * capability matches it so nobody is offered a button the API will refuse:
 * - Administrator, ProjectManager: create/edit/archive/delete project, project members, delete work
 *   item, delete dependency, allocate resources, delete sprint/milestone/release/risk/issue/CR/
 *   approval/document/comment/announcement/discussion.
 * - Administrator, ProjectManager, HR: executive dashboard, all/pending leave, delete leave.
 * - Administrator: users, permissions, workflow create, integrations.
 * Everything else is open to any signed-in user with project access, so this map is not a security
 * boundary. The exact matrix is BRD open question Q3; adjust here when the business confirms it.
 */
export type Capability =
  | "project.create"
  | "project.edit"
  | "project.archive"
  | "milestone.manage"
  | "release.manage"
  | "sprint.manage"
  | "backlog.manage"
  | "workitem.create"
  | "workitem.edit"
  | "workitem.assign"
  | "workitem.delete"
  /** Delete records (sprints, releases, documents, approvals, comments, risks…). API: Administrator, ProjectManager. */
  | "record.delete"
  /** Assign people to a project. API: Administrator, or a project manager of that project. */
  | "member.manage"
  | "comment.create"
  | "document.upload"
  | "document.checkout"
  | "risk.manage"
  | "issue.create"
  | "issue.manage"
  | "cr.create"
  | "cr.approve"
  | "approval.request"
  /** Add dependency links (POST dependencies, open to all). */
  | "dependency.manage"
  /** Remove dependency links (DELETE dependencies/{id}: Administrator, ProjectManager). */
  | "dependency.delete"
  | "resource.assign"
  | "leave.manage"
  | "announcement.create"
  | "discussion.create"
  | "report.executive"
  | "report.share"
  | "admin.users"
  | "admin.permissions"
  | "admin.workflows"
  | "admin.integrations"
  | "admin.audit";

const MEMBER: Capability[] = [
  "workitem.create",
  "workitem.edit",
  "comment.create",
  "document.upload",
  "document.checkout",
  "issue.create",
  "dependency.manage",
  "discussion.create",
];

const LEAD: Capability[] = [
  ...MEMBER,
  "workitem.assign",
  "sprint.manage",
  "backlog.manage",
  "approval.request",
  "issue.manage",
];

const PM: Capability[] = [
  ...LEAD,
  "project.create",
  "project.edit",
  "project.archive",
  "workitem.delete",
  "record.delete",
  "member.manage",
  "milestone.manage",
  "release.manage",
  "dependency.delete",
  "risk.manage",
  "cr.create",
  "cr.approve",
  "resource.assign",
  "leave.manage",
  "announcement.create",
  "report.executive",
  "report.share",
];

const ALL: Capability[] = [
  ...PM,
  "admin.users",
  "admin.permissions",
  "admin.workflows",
  "admin.integrations",
  "admin.audit",
];

const ROLE_CAPABILITIES: Record<RoleName, ReadonlySet<Capability>> = {
  Administrator: new Set(ALL),
  ProjectManager: new Set(PM),
  TeamLead: new Set(LEAD),
  TeamMember: new Set(MEMBER),
  // Stakeholder / client: view progress and deliverables (BRD §5). Read-only, plus commenting and
  // deciding approvals that name them as approver (the backend checks that). The executive
  // dashboard is Administrator/ProjectManager/HR at the API, so it is not offered here.
  Stakeholder: new Set<Capability>(["comment.create"]),
  // HR: sees every project read-only (the backend treats HR as a global viewer), the resource
  // registry and the executive dashboard, and approves or rejects leave.
  HR: new Set<Capability>(["comment.create", "report.executive", "leave.manage"]),
};

export function roleCan(role: RoleName | undefined, cap: Capability): boolean {
  if (!role) return false;
  return ROLE_CAPABILITIES[role]?.has(cap) ?? false;
}
