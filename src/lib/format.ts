import { differenceInCalendarDays, format, formatDistanceToNowStrict, isValid, parseISO } from "date-fns";

function toDate(value: string | Date | null | undefined): Date | null {
  if (!value) return null;
  const d = typeof value === "string" ? parseISO(value) : value;
  return isValid(d) ? d : null;
}

/** 12 Dec 2026 */
export function formatDate(value: string | Date | null | undefined, fallback = "—"): string {
  const d = toDate(value);
  return d ? format(d, "d MMM yyyy") : fallback;
}

/** 12 Dec */
export function formatShortDate(value: string | Date | null | undefined, fallback = "—"): string {
  const d = toDate(value);
  return d ? format(d, "d MMM") : fallback;
}

/** 12 Dec 2026, 14:05 */
export function formatDateTime(value: string | Date | null | undefined, fallback = "—"): string {
  const d = toDate(value);
  return d ? format(d, "d MMM yyyy, HH:mm") : fallback;
}

/** "3 hours ago" */
export function formatRelative(value: string | Date | null | undefined, fallback = "—"): string {
  const d = toDate(value);
  return d ? `${formatDistanceToNowStrict(d)} ago` : fallback;
}

/** yyyy-MM-dd for <input type="date"> */
export function toInputDate(value: string | Date | null | undefined): string {
  const d = toDate(value);
  return d ? format(d, "yyyy-MM-dd") : "";
}

/** <input type="date"> value → ISO string the API accepts, or null when blank. */
export function fromInputDate(value: string | null | undefined): string | null {
  if (!value) return null;
  return `${value}T00:00:00`;
}

export function daysUntil(value: string | null | undefined): number | null {
  const d = toDate(value);
  return d ? differenceInCalendarDays(d, new Date()) : null;
}

export function isOverdue(value: string | null | undefined): boolean {
  const days = daysUntil(value);
  return days !== null && days < 0;
}

export function formatPercent(value: number | null | undefined, digits = 0): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return `${value.toFixed(digits)}%`;
}

const inr = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
export function formatAmount(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return inr.format(value);
}

export function formatHours(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return `${Number.isInteger(value) ? value : value.toFixed(1)}h`;
}
