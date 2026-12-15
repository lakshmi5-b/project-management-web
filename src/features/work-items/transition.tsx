"use client";

import { useQueryClient } from "@tanstack/react-query";
import { createContext, use, useCallback, useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form-controls";
import { Dialog, DialogContent } from "@/components/ui/overlays";
import { useSession } from "@/features/auth/session-context";
import { gateState, useCreateApproval } from "@/features/approvals/api";
import { useApproverCandidates } from "@/features/projects/members-api";
import { useUserMap } from "@/features/users/api";
import { api, errorMessage } from "@/lib/api/client";
import { ApprovalArea, WorkItemStatus } from "@/lib/api/enums";
import type { Approval, WorkItem } from "@/lib/api/types";
import { qk } from "@/lib/query-keys";
import { checkTransition, useUpdateWorkItem, useWorkItemWorkflow } from "./api";

interface TransitionApi {
  /** Validates the move against the workflow and approval gate, then saves it. Resolves true if saved. */
  attempt: (item: WorkItem, to: string) => Promise<boolean>;
}

const TransitionContext = createContext<TransitionApi | null>(null);

export function useTransitionGuard() {
  const ctx = use(TransitionContext);
  if (!ctx) throw new Error("useTransitionGuard must be used inside <TransitionProvider>");
  return ctx;
}

export function TransitionProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const { role } = useSession();
  const { workflow } = useWorkItemWorkflow();
  const update = useUpdateWorkItem();
  const users = useUserMap();
  const [pendingGate, setPendingGate] = useState<{ item: WorkItem; to: string } | null>(null);

  const attempt = useCallback(
    async (item: WorkItem, to: string) => {
      const check = checkTransition(workflow, item.status, to, role);
      if (!check.allowed) {
        if (check.reason) toast.error(check.reason);
        return false;
      }
      try {
        if (check.requiresApproval) {
          const approvals = await qc.fetchQuery({
            queryKey: qk.approvals(item.projectId),
            queryFn: () => api.get<Approval[]>(`approvals/project/${item.projectId}`),
            staleTime: 10_000,
          });
          const gate = gateState(approvals, item.id);
          if (!gate.approved) {
            if (gate.pending) {
              const who = gate.pending.approverId ? users.get(gate.pending.approverId)?.fullName : null;
              toast.info(`Waiting for approval${who ? ` from ${who}` : ""} before moving to ${WorkItemStatus.label(to)}.`);
            } else {
              setPendingGate({ item, to });
            }
            return false;
          }
        }
      } catch (err) {
        // A query failure isn't toasted by the mutation cache, so say it here.
        toast.error(`Couldn't check approvals: ${errorMessage(err)}`);
        return false;
      }
      try {
        await update.mutateAsync({ item, patch: { status: to as WorkItem["status"] } });
        return true;
      } catch {
        return false; // reported by the mutation cache
      }
    },
    [workflow, role, qc, update, users],
  );

  const value = useMemo(() => ({ attempt }), [attempt]);

  return (
    <TransitionContext value={value}>
      {children}
      {pendingGate && (
        <RequestApprovalDialog item={pendingGate.item} to={pendingGate.to} onClose={() => setPendingGate(null)} />
      )}
    </TransitionContext>
  );
}

function RequestApprovalDialog({ item, to, onClose }: { item: WorkItem; to: string; onClose: () => void }) {
  const session = useSession();
  const create = useCreateApproval(item.projectId);
  const { approvers, error: membersError } = useApproverCandidates(item.projectId, session.id);
  const [approverId, setApproverId] = useState("");
  const [area, setArea] = useState<keyof typeof ApprovalArea.def>(to === "Closed" ? "Release" : "UAT");
  const [title, setTitle] = useState(`${item.taskCode}: move to ${WorkItemStatus.label(to)}`);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (!approverId) {
      setError("Choose who should approve this");
      return;
    }
    try {
      await create.mutateAsync({ area, title: title.trim() || item.title, approverId, relatedEntityId: item.id });
      toast.success("Approval requested. The item can move once it's approved.");
      onClose();
    } catch {
      // Already reported by the mutation cache (toast); stay open so nothing is lost.
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        size="sm"
        title="Approval needed"
        description={`The workflow requires approval before ${item.taskCode} moves to ${WorkItemStatus.label(to)}.`}
        footer={
          <>
            <Button onClick={onClose}>Cancel</Button>
            <Button variant="primary" loading={create.isPending} onClick={submit}>
              Request approval
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Field
            label="Approver"
            htmlFor="gate-approver"
            required
            error={error ?? undefined}
            hint={membersError ? "Couldn't load this project's members, so only administrators are listed." : undefined}
          >
            <Select
              id="gate-approver"
              value={approverId}
              onChange={(e) => {
                setApproverId(e.target.value);
                setError(null);
              }}
              aria-invalid={error ? true : undefined}
            >
              <option value="">Select an approver</option>
              {approvers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.fullName} ({u.approverRole})
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Approval stage" htmlFor="gate-area">
            <Select id="gate-area" value={area} onChange={(e) => setArea(e.target.value as typeof area)}>
              {ApprovalArea.options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Title" htmlFor="gate-title">
            <Input id="gate-title" value={title} onChange={(e) => setTitle(e.target.value)} />
          </Field>
        </div>
      </DialogContent>
    </Dialog>
  );
}
