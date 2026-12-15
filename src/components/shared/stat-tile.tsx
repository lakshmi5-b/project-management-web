import Link from "next/link";
import type { ReactNode } from "react";
import { ProgressBar, Skeleton } from "@/components/ui/misc";
import type { AppIcon } from "@/lib/ui/icons";
import { toneWash, type Tone } from "@/lib/ui/semantic";
import { cn } from "@/lib/utils";

/**
 * A headline number with a coloured icon chip and a soft wash in the same hue. The hue says what kind
 * of figure it is (work, risk, money, people); `alert` switches it to red when the number needs action.
 */
export function StatTile({
  label,
  value,
  sub,
  icon: Icon,
  tone = "blue",
  alert,
  href,
  bar,
  barTone = "blue",
  className,
}: {
  label: string;
  value: ReactNode | undefined | null;
  sub?: ReactNode;
  /** Optional percentage shown as a progress bar under the value (red above 100). */
  bar?: number;
  barTone?: "blue" | "green" | "amber";
  icon: AppIcon;
  tone?: Tone;
  alert?: boolean;
  href?: string;
  className?: string;
}) {
  const t = toneWash[alert ? "red" : tone];
  const body = (
    <>
      <span
        className={cn(
          "inline-flex size-9 shrink-0 items-center justify-center rounded-card bg-linear-to-br text-white shadow-control-inset",
          t.icon,
        )}
        aria-hidden
      >
        <Icon className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[12px] font-medium text-slate-600">{label}</span>
        <span
          className={cn(
            "block text-[22px] font-semibold leading-7 tracking-[-0.01em] tabular-nums",
            alert ? "text-red-700" : "text-ink",
          )}
        >
          {value === undefined || value === null ? <Skeleton className="mt-1 h-6 w-10" /> : value}
        </span>
        {sub && <span className="block truncate text-[12px] text-slate-500">{sub}</span>}
        {bar !== undefined && (
          <ProgressBar value={bar} className="mt-1.5 bg-white/70" tone={bar > 100 ? "red" : barTone} label={label} />
        )}
      </span>
    </>
  );
  const base = cn(
    "flex items-center gap-3 rounded-card border border-line border-t-2 px-4 py-3",
    t.bg,
    t.edge,
    className,
  );
  return href ? (
    <Link href={href} className={cn(base, "transition-[transform,box-shadow] hover:-translate-y-0.5 hover:shadow-popover")}>
      {body}
    </Link>
  ) : (
    <div className={base}>{body}</div>
  );
}
