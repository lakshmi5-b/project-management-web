"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * The orbit: Aapmor's logo swoosh, used as the one expressive progress mark in the app.
 *
 * Rules (docs/ui-enhancements.md, frontend-design skill):
 * - Only for things that are in flight: project, sprint and release progress.
 * - At most one large orbit per screen.
 * - The arc starts lower-left, like the swoosh's tail, and sweeps clockwise; periwinkle tail, Aapmor
 *   blue head. It draws once on first paint and never animates otherwise.
 */
export function Orbit({
  value,
  size = 112,
  stroke,
  label,
  tone = "brand",
  className,
  children,
}: {
  /** 0–100. Values above 100 are drawn full and switch to the warning tone. */
  value: number | null | undefined;
  size?: number;
  stroke?: number;
  /** Accessible name, e.g. "Project progress". */
  label: string;
  tone?: "brand" | "warn";
  className?: string;
  /** Centre content, usually the figure. */
  children?: ReactNode;
}) {
  const id = useId().replace(/:/g, "");
  const width = stroke ?? Math.max(4, Math.round(size / 11));
  const r = (size - width) / 2 - 2;
  const c = 2 * Math.PI * r;
  const known = typeof value === "number" && Number.isFinite(value);
  const pct = known ? Math.max(0, Math.min(100, value)) : 0;
  const over = known && value > 100;
  const warn = tone === "warn" || over;

  // Draw from empty on first paint, then hold.
  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    const t = requestAnimationFrame(() => setDrawn(true));
    return () => cancelAnimationFrame(t);
  }, []);
  const shown = drawn ? pct : 0;

  const start = 135; // degrees, lower-left
  const end = ((start + (360 * pct) / 100) * Math.PI) / 180;
  const cx = size / 2;
  const headX = cx + r * Math.cos(end);
  const headY = cx + r * Math.sin(end);

  return (
    <div
      className={cn("relative inline-grid shrink-0 place-items-center", className)}
      style={{ width: size, height: size }}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={known ? Math.round(value) : undefined}
      aria-busy={!known || undefined}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="absolute inset-0" aria-hidden>
        <defs>
          <linearGradient id={`orbit-${id}`} x1="0" y1="1" x2="1" y2="0">
            <stop offset="0%" stopColor={warn ? "#fca5a5" : "var(--color-brand-periwinkle)"} />
            <stop offset="100%" stopColor={warn ? "#dc2626" : "var(--color-brand-blue)"} />
          </linearGradient>
        </defs>
        <circle cx={cx} cy={cx} r={r} fill="none" stroke="var(--color-line)" strokeWidth={width} />
        {known && pct > 0 && (
          <circle
            cx={cx}
            cy={cx}
            r={r}
            fill="none"
            stroke={`url(#orbit-${id})`}
            strokeWidth={width}
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - shown / 100)}
            transform={`rotate(${start} ${cx} ${cx})`}
            style={{ transition: "stroke-dashoffset 900ms cubic-bezier(0.22, 1, 0.36, 1)" }}
          />
        )}
        {known && pct > 0 && size >= 64 && (
          <circle
            cx={headX}
            cy={headY}
            r={width * 0.62}
            fill={warn ? "#dc2626" : "var(--color-brand-blue)"}
            stroke="var(--color-surface)"
            strokeWidth={2}
            className={cn("transition-opacity duration-300", drawn ? "opacity-100 delay-700" : "opacity-0")}
          />
        )}
      </svg>
      <div className="relative text-center">{children}</div>
    </div>
  );
}
