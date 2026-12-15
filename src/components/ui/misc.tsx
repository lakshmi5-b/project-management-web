"use client";

import { Tabs as RT } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function Skeleton({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "animate-shimmer rounded bg-[length:200%_100%] bg-linear-to-r from-slate-200/70 via-slate-100 to-slate-200/70",
        className,
      )}
      aria-hidden
      {...props}
    />
  );
}

export function Badge({
  className,
  tone = "neutral",
  ...props
}: ComponentProps<"span"> & { tone?: "neutral" | "blue" | "green" | "amber" | "red" | "violet" | "outline" }) {
  const tones = {
    neutral: "bg-slate-100 text-slate-700 ring-slate-500/15",
    blue: "bg-brand-50 text-brand-700 ring-brand-blue/15",
    green: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
    amber: "bg-amber-50 text-amber-800 ring-amber-600/20",
    red: "bg-red-50 text-red-700 ring-red-600/15",
    violet: "bg-violet-50 text-violet-700 ring-violet-600/15",
    outline: "bg-surface text-slate-700 ring-line",
  };
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center gap-1 whitespace-nowrap rounded-full px-2 text-[12px] font-medium ring-1 ring-inset",
        tones[tone],
        className,
      )}
      {...props}
    />
  );
}

export function Kbd({ className, ...props }: ComponentProps<"kbd">) {
  return (
    <kbd
      className={cn(
        "inline-flex h-5 min-w-5 items-center justify-center rounded border border-line border-b-2 bg-surface px-1 font-sans text-[11px] font-medium text-slate-500",
        className,
      )}
      {...props}
    />
  );
}

/* ---------------------------------- Tabs ---------------------------------- */

export const Tabs = RT.Root;
export const TabsContent = RT.Content;

export function TabsList({ className, ...props }: ComponentProps<typeof RT.List>) {
  return <RT.List className={cn("flex gap-4 border-b border-line", className)} {...props} />;
}

export function TabsTrigger({ className, ...props }: ComponentProps<typeof RT.Trigger>) {
  return (
    <RT.Trigger
      className={cn(
        "relative -mb-px pb-2 pt-1 text-[13px] font-medium text-slate-600 transition-colors after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:origin-center after:scale-x-0 after:rounded-full after:bg-brand-blue after:transition-transform after:duration-200 hover:text-ink data-[state=active]:text-ink data-[state=active]:after:scale-x-100",
        className,
      )}
      {...props}
    />
  );
}

export function ProgressBar({
  value,
  className,
  tone = "blue",
  label,
}: {
  value: number;
  className?: string;
  tone?: "blue" | "green" | "amber" | "red";
  label?: string;
}) {
  const clamped = Math.max(0, Math.min(100, value));
  const tones = {
    blue: "bg-brand-gradient",
    green: "bg-linear-to-r from-emerald-400 to-emerald-600",
    amber: "bg-linear-to-r from-amber-300 to-amber-500",
    red: "bg-linear-to-r from-red-400 to-red-600",
  };
  return (
    <div
      role="progressbar"
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
      className={cn("h-1.5 w-full overflow-hidden rounded-full bg-slate-200", className)}
    >
      <div
        className={cn("h-full rounded-full transition-[width] duration-500 ease-out", tones[tone])}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}
