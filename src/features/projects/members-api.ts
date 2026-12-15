"use client";

import { useMemo } from "react";
import { useActiveUsers } from "@/features/users/api";
import { UserRole } from "@/lib/api/enums";
import type { ProjectMember, User } from "@/lib/api/types";
import { useProjectMembers } from "./api";

/*
 * Project members (GET /api/projects/{projectId}/members, any user with project access).
 * Approver pickers. Membership reads and writes are in ./api with the Members page.
 */

// The member type and query live with the other project hooks (./api), shared with the Members page.
export type { ProjectMember } from "@/lib/api/types";
export { useProjectMembers } from "./api";

/** Project roles that can approve requests in a project. */
const APPROVER_PROJECT_ROLES = new Set(["ProjectManager", "TeamLead"]);

export type ApproverCandidate = User & { approverRole: string };

/** Pure rule, exported for tests: project managers and team leads of the project, plus administrators, never the requester. */
export function approverCandidates(users: User[], members: ProjectMember[] | undefined, meId: string): ApproverCandidate[] {
  const projectRoleOf = new Map((members ?? []).map((m) => [m.userId, m.projectRole]));
  const out: ApproverCandidate[] = [];
  for (const u of users) {
    if (u.id === meId) continue; // the backend rejects approving your own request
    const projectRole = projectRoleOf.get(u.id);
    if (projectRole && APPROVER_PROJECT_ROLES.has(projectRole)) out.push({ ...u, approverRole: UserRole.label(projectRole) });
    else if (u.role === "Administrator") out.push({ ...u, approverRole: UserRole.label("Administrator") });
  }
  return out;
}

/**
 * Who the current user can ask to approve something in this project. While members load (or if they
 * fail to), only administrators are offered.
 */
export function useApproverCandidates(projectId: string, meId: string) {
  const { data: users, isLoading: usersLoading } = useActiveUsers();
  const { data: members, isLoading: membersLoading, error } = useProjectMembers(projectId);
  const approvers = useMemo(() => approverCandidates(users, members, meId), [users, members, meId]);
  return { approvers, isLoading: usersLoading || membersLoading, error };
}
