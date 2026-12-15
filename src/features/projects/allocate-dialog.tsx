"use client";

import { Search, X } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { toast } from "sonner";
import { UserAvatar } from "@/components/shared/indicators";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Checkbox, Field, Input, Select } from "@/components/ui/form-controls";
import { Dialog, DialogContent } from "@/components/ui/overlays";
import { useResources } from "@/features/resources/api";
import { useUsers } from "@/features/users/api";
import { errorMessage } from "@/lib/api/client";
import { UserRole } from "@/lib/api/enums";
import type { Project } from "@/lib/api/types";
import { fromInputDate, toInputDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { PROJECT_ROLES, useAllocateMembers, useProjectMembers, type ProjectRoleName } from "./api";

export const ROLE_HELP: Record<ProjectRoleName, string> = {
  ProjectManager: "Runs the project: members, planning and approvals",
  TeamLead: "Plans sprints and assigns work",
  TeamMember: "Works on and updates items",
  Stakeholder: "Follows progress and decides approvals",
};

/**
 * Allocate several people to a project at once: they become project members with one project role
 * (so they can open it) and get a resource allocation for a share of their time (so they leave the
 * bench). People already on the project can't be picked again; inactive accounts aren't offered.
 * Open it only for an Administrator or the project's manager (the API refuses anyone else).
 */
export function AllocateDialog({ project, onClose }: { project: Pick<Project, "id" | "name">; onClose: () => void }) {
  const { data: users, isLoading: loadingUsers } = useUsers();
  const { data: members, isLoading: loadingMembers } = useProjectMembers(project.id);
  const { data: resources } = useResources();
  const allocate = useAllocateMembers(project.id);
  const [q, setQ] = useState("");
  const [pct, setPct] = useState("100");
  const [start, setStart] = useState(() => toInputDate(new Date()));
  const [end, setEnd] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{ pct?: string; start?: string; end?: string }>({});
  const [selected, setSelected] = useState<string[]>([]);
  const [role, setRole] = useState<ProjectRoleName>("TeamMember");
  const [error, setError] = useState<string>();
  const listLabel = useId();

  const memberRole = useMemo(() => new Map((members ?? []).map((m) => [m.userId, m.projectRole])), [members]);
  const people = useMemo(
    () => (users ?? []).filter((u) => u.isActive).sort((a, b) => a.fullName.localeCompare(b.fullName)),
    [users],
  );
  const byId = useMemo(() => new Map(people.map((u) => [u.id, u])), [people]);
  const profileOf = useMemo(() => new Map((resources ?? []).map((r) => [r.userId, r])), [resources]);
  const percent = Number(pct);
  const needle = q.trim().toLowerCase();
  const shown = needle
    ? people.filter((u) => `${u.fullName} ${u.email} ${u.userName}`.toLowerCase().includes(needle))
    : people;
  const available = shown.filter((u) => !memberRole.has(u.id));
  const allShownPicked = available.length > 0 && available.every((u) => selected.includes(u.id));

  const toggle = (id: string) => {
    setError(undefined);
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  };
  const toggleAllShown = () =>
    setSelected((s) =>
      allShownPicked ? s.filter((id) => !available.some((u) => u.id === id)) : [...new Set([...s, ...available.map((u) => u.id)])],
    );

  const submit = async () => {
    const next = {
      pct: Number.isFinite(percent) && percent > 0 && percent <= 100 ? undefined : "Enter 1 to 100",
      start: start ? undefined : "Choose a start date",
      end: end && end < start ? "Can't be before the start" : undefined,
    };
    setFieldErrors(next);
    if (!selected.length) setError("Choose at least one person");
    if (!selected.length || Object.values(next).some(Boolean)) return;

    const { added, failed, allocated, noProfile, allocationError } = await allocate.mutateAsync({
      userIds: selected,
      projectRole: role,
      plan: {
        percent,
        startDate: fromInputDate(start)!,
        endDate: fromInputDate(end),
        profileByUser: new Map([...profileOf].map(([userId, r]) => [userId, r.id])),
      },
    });
    const name = (id: string) => byId.get(id)?.fullName ?? "Someone";
    const names = (ids: string[]) => ids.map(name).join(", ");
    if (allocated.length) {
      toast.success(
        allocated.length === 1
          ? `${name(allocated[0])} allocated to ${project.name} at ${percent}%`
          : `${allocated.length} people allocated to ${project.name} at ${percent}%`,
      );
    }
    if (noProfile.length) {
      toast.warning(`${names(noProfile)} added to ${project.name}, but has no resource profile, so no time was allocated.`);
    }
    if (allocationError) {
      toast.error(`Added to the project, but the time allocation failed: ${errorMessage(allocationError)}. Allocate from the Resources page.`);
    }
    if (!added.length && !failed.length) return;
    if (!failed.length) {
      onClose();
      return;
    }
    // Keep the ones that failed selected so the user can retry.
    setSelected(failed.map((f) => f.userId));
    setError(`Couldn't allocate ${names(failed.map((f) => f.userId))}: ${errorMessage(failed[0].error)}`);
  };

  const loading = loadingUsers || loadingMembers;

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        title="Allocate resources"
        size="lg"
        description={`Choose the people who work on ${project.name}. They can open the project once they're added.`}
        footer={
          <>
            <Button onClick={onClose} disabled={allocate.isPending}>
              Cancel
            </Button>
            <Button variant="primary" loading={allocate.isPending} onClick={() => void submit()}>
              {selected.length > 1 ? `Allocate ${selected.length} people` : "Allocate"}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <div>
            <div className="mb-1 flex items-baseline justify-between">
              <span id={listLabel} className="text-[13px] font-medium text-slate-800">
                People <span className="text-red-600" aria-hidden>*</span>
              </span>
              <span className="text-xs text-slate-500" aria-live="polite">
                {selected.length} selected
              </span>
            </div>

            {selected.length > 0 && (
              <ul className="mb-2 flex flex-wrap gap-1.5" aria-label="Selected people">
                {selected.map((id) => (
                  <li key={id}>
                    <span className="inline-flex items-center gap-1 rounded border border-line bg-slate-50 py-0.5 pl-1 pr-0.5 text-xs text-slate-700">
                      <UserAvatar name={byId.get(id)?.fullName} id={id} size="xs" />
                      {byId.get(id)?.fullName ?? "Unknown"}
                      <button
                        type="button"
                        onClick={() => toggle(id)}
                        className="rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                        aria-label={`Remove ${byId.get(id)?.fullName ?? "person"}`}
                      >
                        <X className="size-3" aria-hidden />
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            )}

            <div className={cn("rounded-md border", error ? "border-red-500" : "border-line")}>
              <div className="flex items-center gap-2 border-b border-line px-2.5">
                <Search className="size-4 shrink-0 text-slate-400" aria-hidden />
                <input
                  type="search"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Search by name or email"
                  aria-label="Search people"
                  className="h-9 min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-slate-400"
                />
                {available.length > 1 && (
                  <button type="button" onClick={toggleAllShown} className="shrink-0 text-xs text-brand-blue hover:underline">
                    {allShownPicked ? "Clear shown" : `Select all ${needle ? "shown" : ""}`.trim()}
                  </button>
                )}
              </div>
              <ul role="group" aria-labelledby={listLabel} aria-describedby={error ? "allocate-error" : undefined} className="max-h-64 overflow-y-auto p-1">
                {loading ? (
                  <li className="px-3 py-4 text-center text-[13px] text-slate-500">Loading people…</li>
                ) : shown.length === 0 ? (
                  <li className="px-3 py-4 text-center text-[13px] text-slate-500">No one matches</li>
                ) : (
                  shown.map((u) => {
                    const existing = memberRole.get(u.id);
                    // No current-allocation figure: the API's total ignores allocation dates (see Resources).
                    const hasProfile = profileOf.has(u.id);
                    return (
                      <li key={u.id}>
                        <label
                          className={cn(
                            "flex items-center gap-2.5 rounded px-2 py-1.5 text-[13px]",
                            existing ? "cursor-default text-slate-400" : "cursor-pointer text-slate-800 hover:bg-slate-50",
                          )}
                        >
                          <Checkbox
                            checked={!!existing || selected.includes(u.id)}
                            disabled={!!existing}
                            onChange={() => toggle(u.id)}
                          />
                          <UserAvatar name={u.fullName} id={u.id} size="xs" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate">{u.fullName}</span>
                            <span className="block truncate text-xs text-slate-500">{u.email}</span>
                          </span>
                          <span className="shrink-0 text-xs text-slate-500">
                            {existing
                              ? `On project · ${UserRole.label(existing)}`
                              : hasProfile
                                ? UserRole.label(u.role)
                                : `${UserRole.label(u.role)} · no resource profile`}
                          </span>
                        </label>
                      </li>
                    );
                  })
                )}
              </ul>
            </div>
            {error && (
              <p id="allocate-error" role="alert" className="mt-1 text-xs text-red-700">
                {error}
              </p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <Field
              label="Allocation %"
              htmlFor="allocate-pct"
              required
              error={fieldErrors.pct}
              hint="Share of their time"
            >
              <Input id="allocate-pct" inputMode="numeric" value={pct} onChange={(e) => setPct(e.target.value)} aria-invalid={!!fieldErrors.pct} />
            </Field>
            <Field label="From" htmlFor="allocate-start" required error={fieldErrors.start}>
              <DatePicker id="allocate-start" value={start} clearable={false} invalid={!!fieldErrors.start} onChange={setStart} />
            </Field>
            <Field label="Until" htmlFor="allocate-end" error={fieldErrors.end} hint="Empty if open-ended">
              <DatePicker id="allocate-end" value={end} min={start || undefined} invalid={!!fieldErrors.end} onChange={setEnd} />
            </Field>
          </div>

          <Field label="Project role" htmlFor="allocate-role" hint={`${ROLE_HELP[role]}. Applies to everyone selected; change it per person on the Members page.`}>
            <Select id="allocate-role" value={role} onChange={(e) => setRole(e.target.value as ProjectRoleName)}>
              {PROJECT_ROLES.map((r) => (
                <option key={r} value={r}>
                  {UserRole.label(r)}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </DialogContent>
    </Dialog>
  );
}
