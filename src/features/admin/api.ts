"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { IntegrationType, UserRole } from "@/lib/api/enums";
import type { ActivityLog, Integration, RolePermission, Workflow } from "@/lib/api/types";
import { qk } from "@/lib/query-keys";

type RoleName = keyof typeof UserRole.def;

export function usePermissions() {
  return useQuery({
    queryKey: qk.permissions(),
    queryFn: ({ signal }) => api.get<RolePermission[]>("permissions", undefined, signal),
  });
}

export type PermissionFlags = Pick<RolePermission, "canCreate" | "canView" | "canEdit" | "canDelete" | "canApprove">;

/** ADM-02: upsert one role × resource row. Optimistic so the matrix feels instant. */
export function useSavePermission() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { role: RoleName; resource: string } & PermissionFlags) =>
      api.put<RolePermission>("permissions", { ...v, role: UserRole.toNum(v.role) }),
    onMutate: async (v) => {
      await qc.cancelQueries({ queryKey: qk.permissions() });
      const prev = qc.getQueryData<RolePermission[]>(qk.permissions());
      qc.setQueryData<RolePermission[]>(qk.permissions(), (list = []) => {
        const exists = list.some((p) => p.role === v.role && p.resource === v.resource);
        return exists
          ? list.map((p) => (p.role === v.role && p.resource === v.resource ? { ...p, ...v } : p))
          : [...list, { id: `tmp-${v.role}-${v.resource}`, ...v }];
      });
      return { prev };
    },
    onError: (_e, _v, ctx) => ctx?.prev && qc.setQueryData(qk.permissions(), ctx.prev),
    onSettled: () => qc.invalidateQueries({ queryKey: qk.permissions() }),
  });
}

export function useCreateWorkflow() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: {
      name: string;
      isDefault: boolean;
      transitions: { fromStatus: string; toStatus: string; requiresApproval: boolean; allowedRole: RoleName | null }[];
    }) =>
      api.post<Workflow>("workflows", {
        name: v.name,
        entityType: "WorkItem",
        isDefault: v.isDefault,
        transitions: v.transitions.map((t) => ({ ...t, allowedRole: t.allowedRole ? UserRole.toNum(t.allowedRole) : null })),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.workflows() }),
  });
}

export function useIntegrations() {
  return useQuery({
    queryKey: qk.integrations(),
    queryFn: ({ signal }) => api.get<Integration[]>("integrations", undefined, signal),
  });
}

export function useSaveIntegration() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { integrationType: keyof typeof IntegrationType.def; name: string; isEnabled: boolean; configJson: string | null }) =>
      api.put<Integration>("integrations", { ...v, integrationType: IntegrationType.toNum(v.integrationType) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.integrations() }),
  });
}

/** ADM-05 audit log. The server filters by entity type and caps the count. */
export function useAuditLog(entityType: string, take: number) {
  return useQuery({
    queryKey: qk.audit({ entityType, take }),
    queryFn: ({ signal }) => api.get<ActivityLog[]>("search/audit", { entityType: entityType || undefined, take }, signal),
    placeholderData: keepPreviousData,
  });
}
