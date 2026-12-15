import { statusCategory } from "@/lib/api/enums";
/**
 * The single source of status / priority / type styling (aapmor-design-system skill).
 * Never inline these colours in components.
 */

export type Tone = "neutral" | "sky" | "blue" | "violet" | "amber" | "green" | "orange" | "red" | "muted";

export const toneClasses: Record<Tone, string> = {
  neutral: "bg-slate-100 text-slate-700 ring-slate-500/20",
  sky: "bg-sky-50 text-sky-800 ring-sky-600/20",
  blue: "bg-brand-50 text-brand-700 ring-brand-blue/20",
  violet: "bg-violet-50 text-violet-800 ring-violet-600/20",
  amber: "bg-amber-50 text-amber-900 ring-amber-600/25",
  green: "bg-emerald-50 text-emerald-800 ring-emerald-600/20",
  orange: "bg-orange-50 text-orange-800 ring-orange-600/20",
  red: "bg-red-50 text-red-800 ring-red-600/20",
  muted: "bg-slate-50 text-slate-500 ring-slate-400/20",
};

/** Solid fills for the same tones, for chart bars, dots and legends where a pale tint would vanish. */
export const toneSolid: Record<Tone, string> = {
  neutral: "bg-slate-400",
  sky: "bg-sky-500",
  blue: "bg-brand-blue",
  violet: "bg-violet-500",
  amber: "bg-amber-400",
  green: "bg-emerald-500",
  orange: "bg-orange-500",
  red: "bg-red-500",
  muted: "bg-slate-300",
};

/**
 * Washes for larger areas in the same hue: board lanes, stat tiles. A pale top-to-bottom tint plus
 * the hue's border colour for a top accent edge (`border-t-*`).
 */
export const toneWash: Record<Tone, { bg: string; edge: string; icon: string }> = {
  neutral: { bg: "bg-linear-to-b from-slate-100 to-slate-50", edge: "border-t-slate-400", icon: "from-slate-400 to-slate-600" },
  sky: { bg: "bg-linear-to-b from-sky-100/80 to-sky-50/60", edge: "border-t-sky-500", icon: "from-sky-400 to-sky-600" },
  blue: { bg: "bg-linear-to-b from-brand-100/80 to-brand-50/60", edge: "border-t-brand-blue", icon: "from-[#3b36ff] to-brand-blue" },
  violet: { bg: "bg-linear-to-b from-violet-100/80 to-violet-50/60", edge: "border-t-violet-500", icon: "from-violet-400 to-violet-600" },
  amber: { bg: "bg-linear-to-b from-amber-100/80 to-amber-50/60", edge: "border-t-amber-400", icon: "from-amber-400 to-amber-600" },
  green: { bg: "bg-linear-to-b from-emerald-100/80 to-emerald-50/60", edge: "border-t-emerald-500", icon: "from-emerald-400 to-emerald-600" },
  orange: { bg: "bg-linear-to-b from-orange-100/80 to-orange-50/60", edge: "border-t-orange-500", icon: "from-orange-400 to-orange-600" },
  red: { bg: "bg-linear-to-b from-red-100/80 to-red-50/60", edge: "border-t-red-500", icon: "from-red-400 to-red-600" },
  muted: { bg: "bg-linear-to-b from-slate-100 to-slate-50", edge: "border-t-slate-300", icon: "from-slate-300 to-slate-500" },
};

/** Board lane fills: a whisper of the status hue, so cards (white) still stand out. */
export const toneLane: Record<Tone, string> = {
  neutral: "bg-slate-200/50",
  sky: "bg-sky-100/60",
  blue: "bg-brand-100/50",
  violet: "bg-violet-100/50",
  amber: "bg-amber-100/50",
  green: "bg-emerald-100/50",
  orange: "bg-orange-100/50",
  red: "bg-red-100/50",
  muted: "bg-slate-100",
};

/** Work item status (TSK-06). */
export const workItemStatusTone: Record<string, Tone> = {
  New: "neutral",
  Assigned: "sky",
  InProgress: "blue",
  InReview: "violet",
  Testing: "amber",
  Completed: "green",
  ReOpened: "orange",
  Closed: "muted",
};

/** Statuses that count as "done" for progress and filters. */
export const DONE_STATUSES = new Set(["Completed", "Closed"]);

export const genericStatusTone: Record<string, Tone> = {
  // Projects
  Planning: "neutral",
  Active: "blue",
  OnHold: "amber",
  Archived: "muted",
  // Sprints / milestones / releases
  Planned: "neutral",
  InProgress: "blue",
  Achieved: "green",
  Missed: "red",
  Cancelled: "muted",
  Deployed: "green",
  NotStarted: "neutral",
  Successful: "green",
  Failed: "red",
  // Risks (RSK-03: Open is the "red" bucket until BRD Q11 is answered)
  Open: "red",
  Upcoming: "amber",
  // Issues
  Assigned: "sky",
  Investigating: "violet",
  Resolved: "green",
  // Approvals / CRs
  Draft: "neutral",
  Submitted: "sky",
  Pending: "amber",
  Approved: "green",
  Rejected: "red",
  Returned: "orange",
  Completed: "green",
  Closed: "muted",
};

export const healthTone: Record<string, Tone> = {
  Healthy: "green",
  "At Risk": "red",
};

/** True when the item is in the Done group (any resolution). Reads the API's group when present. */
export function isDoneLike(item: { status: string; statusCategory?: string | null }): boolean {
  return statusCategory(item.status, item.statusCategory) === "Done";
}
