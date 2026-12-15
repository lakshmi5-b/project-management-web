"use client";

import { Check, MoreHorizontal, Plus, X } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Lozenge, UserAvatar } from "@/components/shared/indicators";
import { ConfirmDialog, PageHeader } from "@/components/shared/page";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { DatePicker } from "@/components/ui/date-picker";
import { Checkbox, Field, Select, Textarea } from "@/components/ui/form-controls";
import { Dialog, DialogContent, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/overlays";
import { useCan, useSession } from "@/features/auth/session-context";
import { CountTabs, SearchBox } from "@/features/governance/shared";
import { useActiveUsers, useUserMap } from "@/features/users/api";
import { LeaveStatus, UserRole } from "@/lib/api/enums";
import type { Leave } from "@/lib/api/types";
import { formatDate, formatRelative, fromInputDate } from "@/lib/format";
import { Icons } from "@/lib/ui/icons";
import type { Tone } from "@/lib/ui/semantic";
import { useUrlState } from "@/lib/use-url-state";
import {
  canDecideLeave,
  leaveDays,
  useAllLeave,
  useDecideLeave,
  useDeleteLeave,
  useLeave,
  useLeaveToReview,
  useRequestLeave,
  type LeaveDecision,
  type LeaveStatusName,
} from "./api";

/* --------------------------------- Display --------------------------------- */

/** "Planned" is the API's name for a request nobody has decided on yet; people call it pending. */
const STATUS_LABEL: Record<string, string> = { Planned: "Pending", Approved: "Approved", Rejected: "Rejected", Cancelled: "Cancelled" };
const STATUS_TONE: Record<string, Tone> = { Planned: "amber", Approved: "green", Rejected: "red", Cancelled: "muted" };

export function LeaveStatusBadge({ status }: { status: string }) {
  return (
    <Lozenge tone={STATUS_TONE[status] ?? "neutral"} dot>
      {STATUS_LABEL[status] ?? status}
    </Lozenge>
  );
}

function dateRange(l: Leave) {
  const sameDay = l.endDate.slice(0, 10) === l.startDate.slice(0, 10);
  return sameDay ? formatDate(l.startDate) : `${formatDate(l.startDate)} – ${formatDate(l.endDate)}`;
}

/**
 * One leave request: who (optional), when, how long, the requester's message, the decision and its
 * reason. `actions` sits on the right, next to the status.
 */
export function LeaveRow({ leave, showPerson, actions }: { leave: Leave; showPerson?: boolean; actions?: ReactNode }) {
  const users = useUserMap();
  const name = leave.fullName || users.get(leave.userId)?.fullName || "Unknown user";
  const decider = leave.decidedById ? (users.get(leave.decidedById)?.fullName ?? "an approver") : null;
  const days = leaveDays(leave);
  const message = leave.message || leave.reason;
  return (
    <li className="flex items-start gap-3 border-b border-slate-100 px-4 py-3 text-[13px] last:border-b-0">
      {showPerson && <UserAvatar name={name} id={leave.userId} size="md" />}
      <div className="min-w-0 flex-1">
        {showPerson && <p className="font-medium text-slate-900">{name}</p>}
        <p className={showPerson ? "text-slate-700" : "font-medium text-slate-900"}>
          {dateRange(leave)}
          <span className="ml-2 font-normal text-slate-500">
            {days} {days === 1 ? "day" : "days"}
          </span>
        </p>
        {message && <p className="mt-0.5 whitespace-pre-wrap break-words text-slate-600">{message}</p>}
        {leave.status === "Planned" && (
          <p className="mt-1 text-xs text-slate-500">
            {leave.approverId
              ? `Waiting for ${leave.approverName || users.get(leave.approverId)?.fullName || "the approver"}`
              : "Waiting for HR, a project manager or an administrator"}
          </p>
        )}
        {leave.status !== "Planned" && decider && (
          <p className="mt-1 text-xs text-slate-500">
            {STATUS_LABEL[leave.status] ?? leave.status} by {decider}
            {leave.decidedAt && <> {formatRelative(leave.decidedAt)}</>}
            {leave.decisionReason && <span className="text-slate-700">: {leave.decisionReason}</span>}
          </p>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <LeaveStatusBadge status={leave.status} />
        {actions}
      </div>
    </li>
  );
}

/* ---------------------------------- Page ----------------------------------- */

type Tab = "mine" | "review" | "all";

/** Team members are never offered as leave approvers. */
export const canBeLeaveApprover = (role: string) => role !== "TeamMember";

/**
 * Everyone who can be named as an approver has To review; HR, PMs and admins also have All leave.
 * Reviewers land on To review, everyone else on their own leave (?tab= picks another).
 */
function currentTab(requested: string, canManage: boolean, canReview: boolean): Tab {
  if (requested === "mine") return "mine";
  if (requested === "review" && canReview) return "review";
  if (requested === "all" && canManage) return "all";
  return canManage ? "review" : "mine";
}
const defaultTab = (canManage: boolean): Tab => (canManage ? "review" : "mine");

/** RES-05 leave: request leave, follow its decision, and (HR, PMs, admins) review everyone's. */
export function LeaveView() {
  const me = useSession();
  const canManage = useCan("leave.manage");
  const url = useUrlState();
  const [requesting, setRequesting] = useState(false);

  const mine = useLeave(me.id);
  const toReview = useLeaveToReview(canManage);
  // A team member only gets the tab if an older request still names them.
  const canReview = canBeLeaveApprover(me.role) || (toReview.data?.length ?? 0) > 0;
  const tab = currentTab(url.get("tab"), canManage, canReview);

  return (
    <div className="pb-10">
      <PageHeader
        title="Leave"
        actions={
          <Button variant="primary" onClick={() => setRequesting(true)}>
            <Plus aria-hidden /> Request leave
          </Button>
        }
      />
      <div className="px-6">
        <CountTabs
          value={tab}
          onChange={(t) => url.set({ tab: t === defaultTab(canManage) ? null : t })}
          tabs={[
            ...(canReview ? [{ key: "review" as const, label: "To review", count: toReview.data?.length ?? 0 }] : []),
            ...(canManage ? [{ key: "all" as const, label: "All leave" }] : []),
            { key: "mine" as const, label: "My leave", count: mine.data?.length ?? 0 },
          ]}
        />
        <div className="pt-3">
          {tab === "review" && <ReviewQueue canManage={canManage} />}
          {tab === "all" && <AllLeave />}
          {tab === "mine" && <MyLeave />}
        </div>
      </div>
      {requesting && <RequestLeaveDialog onClose={() => setRequesting(false)} />}
    </div>
  );
}

function ListFrame({ children }: { children: ReactNode }) {
  return <div className="overflow-hidden rounded-card border border-line bg-surface">{children}</div>;
}

function MyLeave() {
  const me = useSession();
  const { data, isLoading, error, refetch } = useLeave(me.id);
  return (
    <ListFrame>
      {error ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : isLoading ? (
        <TableSkeleton rows={3} cols={3} />
      ) : !data?.length ? (
        <EmptyState icon={Icons.calendarOff} title="No leave yet" description="Requests you make appear here with their status." />
      ) : (
        <ul aria-label="My leave">
          {data.map((l) => (
            <LeaveRow key={l.id} leave={l} />
          ))}
        </ul>
      )}
    </ListFrame>
  );
}

/** Pending requests, soonest first, decided in one click (reject asks for an optional reason). */
function ReviewQueue({ canManage }: { canManage: boolean }) {
  const me = useSession();
  const { data, isLoading, error, refetch } = useLeaveToReview(canManage);
  const decide = useDecideLeave();
  const [rejecting, setRejecting] = useState<Leave | null>(null);

  const approve = (l: Leave) =>
    decide.mutate(
      { id: l.id, status: "Approved" },
      { onSuccess: () => toast.success("Leave approved") },
    );

  return (
    <ListFrame>
      {error ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : isLoading ? (
        <TableSkeleton rows={4} cols={3} />
      ) : !data?.length ? (
        <EmptyState
          icon={Icons.checkCircle}
          title="Nothing to review"
          description={
            canManage
              ? "Requests that name you as approver, and older ones without an approver, appear here until they're decided."
              : "When someone names you as the approver for their leave, it appears here for you to approve or reject."
          }
        />
      ) : (
        <ul aria-label="Leave to review">
          {data.map((l) => {
            const own = l.userId === me.id;
            const allowed = canDecideLeave(l, me);
            const busy = decide.isPending && decide.variables?.id === l.id;
            return (
              <LeaveRow
                key={l.id}
                leave={l}
                showPerson
                actions={
                  own ? (
                    <span className="ml-1 text-xs text-slate-500">Your request</span>
                  ) : !allowed ? (
                    <span className="ml-1 text-xs text-slate-500">For the named approver</span>
                  ) : (
                    <>
                      <Button size="sm" variant="ghost" className="ml-1" onClick={() => setRejecting(l)} disabled={busy}>
                        <X aria-hidden /> Reject
                      </Button>
                      <Button size="sm" variant="primary" onClick={() => approve(l)} loading={busy}>
                        <Check aria-hidden /> Approve
                      </Button>
                    </>
                  )
                }
              />
            );
          })}
        </ul>
      )}
      {rejecting && <DecisionDialog leave={rejecting} decision="Rejected" onClose={() => setRejecting(null)} />}
    </ListFrame>
  );
}

const STATUS_FILTERS: { value: LeaveStatusName | ""; label: string }[] = [
  { value: "", label: "Any status" },
  ...LeaveStatus.names.map((n) => ({ value: n, label: STATUS_LABEL[n] ?? n })),
];

/** Everyone's leave, newest first, filtered by status and person. Cancel or delete from the menu. */
function AllLeave() {
  const me = useSession();
  const [status, setStatus] = useState<LeaveStatusName | "">("");
  const [q, setQ] = useState("");
  const { data, isLoading, error, refetch } = useAllLeave(status);
  const users = useUserMap();
  const [cancelling, setCancelling] = useState<Leave | null>(null);
  const [deleting, setDeleting] = useState<Leave | null>(null);
  const remove = useDeleteLeave();

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return data ?? [];
    return (data ?? []).filter((l) => {
      const name = l.fullName || users.get(l.userId)?.fullName || "";
      return name.toLowerCase().includes(needle) || (l.userName ?? "").toLowerCase().includes(needle);
    });
  }, [data, q, users]);

  return (
    <>
      <div className="flex flex-wrap items-center gap-2 pb-3">
        <SearchBox value={q} onChange={setQ} placeholder="Search by name" />
        <Select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value as LeaveStatusName | "")} className="w-44">
          {STATUS_FILTERS.map((f) => (
            <option key={f.value} value={f.value}>
              {f.label}
            </option>
          ))}
        </Select>
      </div>
      <ListFrame>
        {error ? (
          <ErrorState error={error} onRetry={() => refetch()} />
        ) : isLoading ? (
          <TableSkeleton rows={5} cols={3} />
        ) : !rows.length ? (
          <EmptyState
            icon={Icons.calendarOff}
            title={data?.length ? "No one matches" : "No leave recorded"}
            description={data?.length ? "Try another name or status." : undefined}
          />
        ) : (
          <ul aria-label="All leave">
            {rows.map((l) => {
              const cancellable = (l.status === "Planned" || l.status === "Approved") && l.userId !== me.id && canDecideLeave(l, me);
              return (
                <LeaveRow
                  key={l.id}
                  leave={l}
                  showPerson
                  actions={
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button size="icon-sm" variant="ghost" aria-label={`Actions for leave of ${l.fullName ?? "this person"}`}>
                          <MoreHorizontal />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {cancellable && <DropdownMenuItem onSelect={() => setCancelling(l)}>Cancel leave</DropdownMenuItem>}
                        <DropdownMenuItem danger onSelect={() => setDeleting(l)}>
                          Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  }
                />
              );
            })}
          </ul>
        )}
      </ListFrame>
      {cancelling && <DecisionDialog leave={cancelling} decision="Cancelled" onClose={() => setCancelling(null)} />}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete this leave?"
        description={
          deleting && (
            <>
              {deleting.fullName ?? "This person"}&apos;s leave for {dateRange(deleting)} is removed for good. To keep a record, cancel it
              instead.
            </>
          )
        }
        onConfirm={async () => {
          if (!deleting) return;
          await remove.mutateAsync(deleting.id);
          toast.success("Leave deleted");
        }}
      />
    </>
  );
}

/* --------------------------------- Dialogs --------------------------------- */

const DECISION_COPY: Record<Exclude<LeaveDecision, "Approved">, { title: string; action: string; done: string; hint: string }> = {
  Rejected: { title: "Reject leave", action: "Reject", done: "Leave rejected", hint: "Optional. The requester sees this with the decision." },
  Cancelled: { title: "Cancel leave", action: "Cancel leave", done: "Leave cancelled", hint: "Optional. The requester sees this." },
};

function DecisionDialog({ leave, decision, onClose }: { leave: Leave; decision: Exclude<LeaveDecision, "Approved">; onClose: () => void }) {
  const decide = useDecideLeave();
  const [reason, setReason] = useState("");
  const copy = DECISION_COPY[decision];
  const submit = async () => {
    try {
      await decide.mutateAsync({ id: leave.id, status: decision, reason });
      toast.success(copy.done);
      onClose();
    } catch {
      // The global mutation error handler shows the failure; keep the dialog open.
    }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        size="sm"
        title={copy.title}
        description={`${leave.fullName ?? "Leave"}: ${dateRange(leave)}`}
        footer={
          <>
            <Button onClick={onClose}>Back</Button>
            <Button variant="danger" onClick={submit} loading={decide.isPending}>
              {copy.action}
            </Button>
          </>
        }
      >
        <Field label="Reason" htmlFor="lv-decision-reason" hint={copy.hint}>
          <Textarea id="lv-decision-reason" rows={3} autoFocus value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Request leave for yourself. Everyone applies the same way, HR and managers included. The API
 * notifies the approvers (in the app, and by email where enabled): active HR, Project Managers and
 * Administrators, plus the PMs of projects the requester has work in. You can't approve your own.
 */
export function RequestLeaveDialog({ onClose }: { onClose: () => void }) {
  const me = useSession();
  const request = useRequestLeave();
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [message, setMessage] = useState("");
  const [approverId, setApproverId] = useState("");
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const { data: people, isLoading: loadingPeople } = useActiveUsers();
  const approvers = useMemo(
    () =>
      people
        .filter((u) => u.id !== me.id && canBeLeaveApprover(u.role))
        .map((u) => ({ value: u.id, label: u.fullName, description: UserRole.label(u.role), keywords: [u.email, u.userName] })),
    [people, me.id],
  );
  const approverName = approvers.find((o) => o.value === approverId)?.label;
  const savedEmailPref = useUserMap().get(me.id)?.emailNotificationsEnabled;
  // null until the box is touched, so an untouched form never changes the saved setting.
  const [emailMe, setEmailMe] = useState<boolean | null>(null);

  const submit = async () => {
    const next = {
      start: start ? undefined : "Choose the first day",
      end: lastDayError(start, end),
      approver: approverId ? undefined : "Choose who approves it",
    };
    setErrors(next);
    if (next.start || next.end || next.approver) return;
    try {
      await request.mutateAsync({
        userId: me.id,
        startDate: fromInputDate(start)!,
        endDate: fromInputDate(end)!,
        message: message.trim() || null,
        approverId,
        emailNotificationsEnabled: emailMe ?? undefined,
      });
      toast.success(`Leave requested. ${approverName ?? "Your approver"} has been notified.`);
      onClose();
    } catch {
      // The failure toast comes from the global mutation error handler; keep the form open.
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        size="sm"
        title="Request leave"
        footer={
          <>
            <Button onClick={onClose}>Cancel</Button>
            <Button variant="primary" onClick={submit} loading={request.isPending}>
              Send request
            </Button>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="First day" htmlFor="lv-start" required error={errors.start}>
            <DatePicker id="lv-start" value={start} clearable={false} invalid={!!errors.start} onChange={setStart} />
          </Field>
          <Field label="Last day" htmlFor="lv-end" required error={errors.end}>
            <DatePicker id="lv-end" value={end} min={start || undefined} clearable={false} invalid={!!errors.end} onChange={setEnd} />
          </Field>
          <Field
            label="Approver"
            htmlFor="lv-approver"
            required
            className="sm:col-span-2"
            error={errors.approver}
            hint="They're notified and emailed, along with HR and administrators. Only they, HR or an administrator can approve or reject it."
          >
            <Combobox
              id="lv-approver"
              value={approverId}
              onChange={(v) => {
                setApproverId(v);
                setErrors((e) => ({ ...e, approver: undefined }));
              }}
              options={approvers}
              placeholder={loadingPeople ? "Loading people…" : "Choose your manager or approver"}
              searchPlaceholder="Search by name or email"
              emptyText="No one matches"
              invalid={!!errors.approver}
            />
          </Field>
          <Field label="Message" htmlFor="lv-message" className="sm:col-span-2" hint="Your approver sees this with your request.">
            <Textarea id="lv-message" rows={3} value={message} onChange={(e) => setMessage(e.target.value)} />
          </Field>
          <label className="flex items-start gap-2 text-[13px] text-slate-700 sm:col-span-2">
            <Checkbox
              className="mt-0.5"
              checked={emailMe ?? savedEmailPref ?? true}
              onChange={(e) => setEmailMe(e.target.checked)}
            />
            <span>
              Email me when it&apos;s approved or rejected
              <span className="block text-xs text-slate-500">Saved to your profile for all email notifications.</span>
            </span>
          </label>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function lastDayError(start: string, end: string): string | undefined {
  if (!end) return "Choose the last day";
  if (start && end < start) return "The last day can't be before the first";
  return undefined;
}
