import {
  ArrowElbowDownRightIcon,
  BookmarkSimpleIcon,
  BugIcon,
  CheckIcon,
  LightningIcon,
  StackSimpleIcon,
  type Icon as PhosphorIcon,
} from "@phosphor-icons/react";
import { ChevronDown, ChevronUp, ChevronsUp, Equal } from "lucide-react";
import { Priority, WorkItemStatus, WorkItemType } from "@/lib/api/enums";
import { genericStatusTone, toneClasses, toneSolid, workItemStatusTone, type Tone } from "@/lib/ui/semantic";
import { cn, initials } from "@/lib/utils";

/* ------------------------------ Status lozenge ----------------------------- */

/**
 * Pill with a tinted fill and a hairline ring in the same hue. `dot` adds a solid status dot, used by
 * the status badges so the state reads at a glance even in dense tables.
 */
export function Lozenge({
  tone,
  dot,
  children,
  className,
}: {
  tone: Tone;
  dot?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-5 max-w-full items-center gap-1.5 rounded-full px-2 text-[12px] font-medium leading-none ring-1 ring-inset",
        toneClasses[tone],
        className,
      )}
    >
      {dot && <span className={cn("size-1.5 shrink-0 rounded-full", toneSolid[tone])} aria-hidden />}
      <span className="truncate">{children}</span>
    </span>
  );
}

export function WorkItemStatusBadge({ status, className }: { status: string; className?: string }) {
  return (
    <Lozenge tone={workItemStatusTone[status] ?? "neutral"} dot className={className}>
      {WorkItemStatus.label(status)}
    </Lozenge>
  );
}

/** For projects, sprints, releases, risks, issues, CRs, approvals. Splits PascalCase for display. */
export function StatusBadge({ status, label, className }: { status: string; label?: string; className?: string }) {
  return (
    <Lozenge tone={genericStatusTone[status] ?? "neutral"} dot className={className}>
      {label ?? status.replace(/([a-z])([A-Z])/g, "$1 $2")}
    </Lozenge>
  );
}

/* --------------------------------- Priority -------------------------------- */

const priorityMeta: Record<string, { icon: typeof ChevronUp; className: string }> = {
  Critical: { icon: ChevronsUp, className: "text-red-600" },
  High: { icon: ChevronUp, className: "text-orange-500" },
  Medium: { icon: Equal, className: "text-amber-500" },
  Low: { icon: ChevronDown, className: "text-sky-600" },
};

export function PriorityIcon({ priority, className }: { priority: string; className?: string }) {
  const meta = priorityMeta[priority] ?? priorityMeta.Medium;
  const Icon = meta.icon;
  return (
    <Icon
      className={cn("size-4 shrink-0", meta.className, className)}
      strokeWidth={2.5}
      role="img"
      aria-label={`${Priority.label(priority)} priority`}
    />
  );
}

export function PriorityLabel({ priority }: { priority: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <PriorityIcon priority={priority} />
      <span>{Priority.label(priority)}</span>
    </span>
  );
}

/* ------------------------------ Work item type ----------------------------- */

const typeMeta: Record<string, { icon: PhosphorIcon; className: string }> = {
  Epic: { icon: LightningIcon, className: "from-purple-500 to-purple-700" },
  Feature: { icon: StackSimpleIcon, className: "from-indigo-400 to-indigo-600" },
  UserStory: { icon: BookmarkSimpleIcon, className: "from-emerald-500 to-emerald-700" },
  Bug: { icon: BugIcon, className: "from-red-500 to-red-700" },
  Task: { icon: CheckIcon, className: "from-[#3b36ff] to-brand-blue" },
  SubTask: { icon: ArrowElbowDownRightIcon, className: "from-sky-400 to-sky-600" },
};

export function TypeIcon({ type, className }: { type: string; className?: string }) {
  const meta = typeMeta[type] ?? typeMeta.Task;
  const Icon = meta.icon;
  return (
    <span
      className={cn(
        "inline-flex size-4 shrink-0 items-center justify-center rounded-[4px] bg-linear-to-br shadow-[inset_0_1px_0_rgb(255_255_255/0.25)]",
        meta.className,
        className,
      )}
      role="img"
      aria-label={WorkItemType.label(type)}
      title={WorkItemType.label(type)}
    >
      <Icon className="size-3 text-white" weight={type === "Task" || type === "SubTask" ? "bold" : "fill"} aria-hidden />
    </span>
  );
}

/* --------------------------------- Avatar ---------------------------------- */

/* Two-stop gradients keep initials legible (the darker stop sits under the text) and add some life. */
const avatarPalette = [
  "from-sky-500 to-sky-700",
  "from-emerald-500 to-emerald-700",
  "from-violet-500 to-violet-700",
  "from-amber-500 to-amber-700",
  "from-rose-500 to-rose-700",
  "from-teal-500 to-teal-700",
  "from-indigo-500 to-indigo-700",
  "from-orange-500 to-orange-700",
];

function hash(value: string) {
  let h = 0;
  for (let i = 0; i < value.length; i++) h = (h * 31 + value.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export function UserAvatar({
  name,
  id,
  size = "md",
  className,
}: {
  name: string | null | undefined;
  id?: string | null;
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
}) {
  const sizes = { xs: "size-5 text-[9px]", sm: "size-6 text-[10px]", md: "size-7 text-[11px]", lg: "size-9 text-[13px]" };
  if (!name) {
    return (
      <span
        className={cn(
          "inline-flex shrink-0 items-center justify-center rounded-full border border-dashed border-slate-400 bg-surface text-slate-400",
          sizes[size],
          className,
        )}
        role="img"
        aria-label="Unassigned"
        title="Unassigned"
      >
        ?
      </span>
    );
  }
  const color = avatarPalette[hash(id ?? name) % avatarPalette.length];
  return (
    <span
      className={cn(
        "inline-flex shrink-0 select-none items-center justify-center rounded-full bg-linear-to-br font-semibold text-white ring-2 ring-surface",
        color,
        sizes[size],
        className,
      )}
      role="img"
      aria-label={name}
      title={name}
    >
      {initials(name)}
    </span>
  );
}
