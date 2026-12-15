"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { MilestoneStatus, Priority, ProjectStatus, ProjectType, UserRole } from "@/lib/api/enums";
import type { Milestone, Project, ProjectDashboard, ProjectManagerDashboard, ProjectMember } from "@/lib/api/types";
import { qk } from "@/lib/query-keys";

export function useProjects(includeArchived = false) {
  return useQuery({
    queryKey: qk.projects(includeArchived),
    queryFn: ({ signal }) => api.get<Project[]>("projects", { includeArchived }, signal),
  });
}

export function useProject(id: string) {
  return useQuery({
    queryKey: qk.project(id),
    queryFn: ({ signal }) => api.get<Project>(`projects/${id}`, undefined, signal),
    enabled: !!id,
  });
}

/**
 * Warms the cache for a project before the user opens it (hover or focus on a project link), so the
 * project header and its work items are usually ready by the time the page renders.
 */
export function usePrefetchProject() {
  const qc = useQueryClient();
  return (id: string) => {
    void qc.prefetchQuery({
      queryKey: qk.project(id),
      queryFn: ({ signal }) => api.get<Project>(`projects/${id}`, undefined, signal),
      staleTime: 30_000,
    });
    void qc.prefetchQuery({
      queryKey: qk.workItems(id),
      queryFn: ({ signal }) => api.get<unknown[]>(`workitems/project/${id}`, undefined, signal),
      staleTime: 30_000,
    });
  };
}

export function useProjectDashboard(id: string) {
  return useQuery({
    queryKey: qk.projectDashboard(id),
    queryFn: ({ signal }) => api.get<ProjectDashboard>(`projects/${id}/dashboard`, undefined, signal),
  });
}

export function usePmDashboard(projectId: string) {
  return useQuery({
    queryKey: qk.pmDashboard(projectId),
    queryFn: ({ signal }) =>
      api.get<ProjectManagerDashboard>(`dashboards/project-manager/${projectId}`, undefined, signal),
  });
}

export interface ProjectFormValues {
  /** Only sent on create; keys can't be changed afterwards. Empty lets the API suggest one. */
  key?: string;
  name: string;
  clientName: string;
  projectManagerId: string;
  startDate: string;
  endDate: string;
  projectType: keyof typeof ProjectType.def;
  priority: keyof typeof Priority.def;
  status: keyof typeof ProjectStatus.def;
  budget: number;
  budgetConsumed: number;
  isOnHold: boolean;
}

export function useCreateProject() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: ProjectFormValues) =>
      api.post<Project>("projects", {
        key: v.key || null,
        name: v.name,
        clientName: v.clientName,
        projectManagerId: v.projectManagerId,
        startDate: v.startDate,
        endDate: v.endDate,
        projectType: ProjectType.toNum(v.projectType),
        priority: Priority.toNum(v.priority),
        budget: v.budget,
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.projectsAll() }),
  });
}

export function useUpdateProject(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: ProjectFormValues) =>
      api.put<Project>(`projects/${id}`, {
        name: v.name,
        clientName: v.clientName,
        projectManagerId: v.projectManagerId,
        startDate: v.startDate,
        endDate: v.endDate,
        projectType: ProjectType.toNum(v.projectType),
        priority: Priority.toNum(v.priority),
        status: ProjectStatus.toNum(v.status),
        budget: v.budget,
        budgetConsumed: v.budgetConsumed,
        isOnHold: v.isOnHold,
      }),
    onSuccess: (project) => {
      qc.setQueryData(qk.project(id), project);
      qc.invalidateQueries({ queryKey: qk.projectsAll() });
      qc.invalidateQueries({ queryKey: qk.projectDashboard(id) });
    },
  });
}

/** Builds full form values from a project, so single-field changes can go through the full PUT. */
export function projectToForm(p: Project): ProjectFormValues {
  return {
    name: p.name,
    clientName: p.clientName,
    projectManagerId: p.projectManagerId,
    startDate: p.startDate,
    endDate: p.endDate,
    projectType: p.projectType,
    priority: p.priority,
    status: p.status,
    budget: p.budget,
    budgetConsumed: p.budgetConsumed,
    isOnHold: p.isOnHold,
  };
}

export function useArchiveProject() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post(`projects/${id}/archive`),
    onSuccess: (_d, id) => {
      qc.invalidateQueries({ queryKey: qk.projectsAll() });
      qc.invalidateQueries({ queryKey: qk.project(id) });
    },
  });
}

/* -------------------------------- Milestones ------------------------------- */

export function useMilestones(projectId: string) {
  return useQuery({
    queryKey: qk.milestones(projectId),
    queryFn: ({ signal }) => api.get<Milestone[]>(`milestones/project/${projectId}`, undefined, signal),
  });
}

export interface MilestoneFormValues {
  name: string;
  description: string | null;
  dueDate: string;
  releaseId: string | null;
  status: keyof typeof MilestoneStatus.def;
  completedDate: string | null;
}

export function useSaveMilestone(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, values }: { id?: string; values: MilestoneFormValues }) =>
      id
        ? api.put<Milestone>(`milestones/${id}`, {
            name: values.name,
            description: values.description,
            dueDate: values.dueDate,
            releaseId: values.releaseId,
            status: MilestoneStatus.toNum(values.status),
            completedDate: values.completedDate,
          })
        : api.post<Milestone>("milestones", {
            projectId,
            releaseId: values.releaseId,
            name: values.name,
            description: values.description,
            dueDate: values.dueDate,
          }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.milestones(projectId) });
      qc.invalidateQueries({ queryKey: qk.projectDashboard(projectId) });
    },
  });
}

export function useDeleteMilestone(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`milestones/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.milestones(projectId) });
      qc.invalidateQueries({ queryKey: qk.projectDashboard(projectId) });
    },
  });
}

/* ---------------------------------- Members --------------------------------- */

/** Roles a person can hold inside a project (the API refuses any other). */
export const PROJECT_ROLES = ["ProjectManager", "TeamLead", "TeamMember", "Stakeholder"] as const;
export type ProjectRoleName = (typeof PROJECT_ROLES)[number];

export function useProjectMembers(projectId: string) {
  return useQuery({
    queryKey: qk.projectMembers(projectId),
    queryFn: ({ signal }) => api.get<ProjectMember[]>(`projects/${projectId}/members`, undefined, signal),
    enabled: !!projectId,
  });
}

function useMemberMutation<V>(projectId: string, fn: (v: V) => Promise<unknown>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.projectMembers(projectId) });
      // Membership decides which projects someone can open.
      qc.invalidateQueries({ queryKey: qk.projectsAll() });
    },
  });
}

/**
 * Makes someone a project member (TeamMember) unless they already are. Assigning an existing member
 * would overwrite their project role, so the caller passes the current list.
 */
export function useEnsureMember() {
  const qc = useQueryClient();
  return useMutation({
    meta: { silent: true },
    mutationFn: async (v: { projectId: string; userId: string; members: ProjectMember[] }) => {
      if (v.members.some((m) => m.userId === v.userId)) return false;
      await api.post<ProjectMember>(`projects/${v.projectId}/members`, { userId: v.userId, projectRole: UserRole.toNum("TeamMember") });
      return true;
    },
    onSettled: (_d, _e, v) => {
      qc.invalidateQueries({ queryKey: qk.projectMembers(v.projectId) });
      qc.invalidateQueries({ queryKey: qk.projectsAll() });
    },
  });
}

export function useChangeMemberRole(projectId: string) {
  return useMemberMutation(projectId, (v: { userId: string; projectRole: ProjectRoleName }) =>
    api.put<ProjectMember>(`projects/${projectId}/members/${v.userId}`, { projectRole: UserRole.toNum(v.projectRole) }),
  );
}

export function useRemoveMember(projectId: string) {
  return useMemberMutation(projectId, (userId: string) => api.delete(`projects/${projectId}/members/${userId}`));
}

export function useDeleteProject() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`projects/${id}`),
    onSuccess: (_d, id) => {
      qc.removeQueries({ queryKey: qk.project(id) });
      qc.invalidateQueries({ queryKey: qk.projectsAll() });
    },
  });
}

export interface AllocationPlan {
  percent: number;
  startDate: string;
  endDate: string | null;
  /** userId → resource profile id. People without a profile are added to the project only. */
  profileByUser: Map<string, string>;
}

export interface AllocationResult {
  added: string[];
  failed: { userId: string; error: unknown }[];
  /** Added people whose time was allocated (they come off the bench). */
  allocated: string[];
  /** Added people with no resource profile, so no allocation could be recorded. */
  noProfile: string[];
  allocationError?: unknown;
}

/**
 * Allocates people to a project in two steps: makes them project members (so they can open it),
 * then records a resource allocation for their time (allocation %, bench). The member call goes one
 * person at a time so a refusal names who failed; allocations go in one bulk call.
 */
export function useAllocateMembers(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    // The dialog reports partial failures itself.
    meta: { silent: true },
    mutationFn: async (v: { userIds: string[]; projectRole: ProjectRoleName; plan: AllocationPlan }): Promise<AllocationResult> => {
      const projectRole = UserRole.toNum(v.projectRole);
      const results = await Promise.allSettled(
        v.userIds.map((userId) => api.post<ProjectMember>(`projects/${projectId}/members`, { userId, projectRole })),
      );
      const added: string[] = [];
      const failed: AllocationResult["failed"] = [];
      results.forEach((r, i) => (r.status === "fulfilled" ? added.push(v.userIds[i]) : failed.push({ userId: v.userIds[i], error: r.reason })));

      const withProfile = added.filter((id) => v.plan.profileByUser.has(id));
      const noProfile = added.filter((id) => !v.plan.profileByUser.has(id));
      let allocated: string[] = [];
      let allocationError: unknown;
      if (withProfile.length) {
        try {
          await api.post("resources/allocate/bulk", {
            projectId,
            startDate: v.plan.startDate,
            endDate: v.plan.endDate,
            defaultAllocationPercentage: v.plan.percent,
            allocations: withProfile.map((id) => ({ resourceProfileId: v.plan.profileByUser.get(id) })),
          });
          allocated = withProfile;
        } catch (e) {
          allocationError = e;
        }
      }
      return { added, failed, allocated, noProfile, allocationError };
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: qk.projectMembers(projectId) });
      qc.invalidateQueries({ queryKey: qk.projectsAll() });
      qc.invalidateQueries({ queryKey: qk.resources() });
      qc.invalidateQueries({ queryKey: qk.projectDashboard(projectId) });
    },
  });
}
