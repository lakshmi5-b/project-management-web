"use client";

import { ChevronDown, Search } from "lucide-react";
import { StatusBadge } from "@/components/shared/indicators";
import { Input } from "@/components/ui/form-controls";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/overlays";
import { cn } from "@/lib/utils";

/** Status lozenge that opens a menu of the other statuses (Jira's status button, in a table cell). */
export function StatusMenu<S extends string>({
  status,
  options,
  onChange,
  disabled,
  label,
}: {
  status: S;
  options: { value: S; label: string }[];
  onChange: (next: S) => void;
  disabled?: boolean;
  label: string;
}) {
  const current = options.find((o) => o.value === status);
  if (disabled) return <StatusBadge status={status} label={current?.label} />;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`${label}: ${current?.label ?? status}. Change status`}
          className="group inline-flex items-center gap-0.5 rounded focus-visible:outline-2"
        >
          <StatusBadge status={status} label={current?.label} />
          <ChevronDown className="size-3.5 text-slate-400 group-hover:text-slate-700" aria-hidden />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuLabel>Move to</DropdownMenuLabel>
        {options
          .filter((o) => o.value !== status)
          .map((o) => (
            <DropdownMenuItem key={o.value} onSelect={() => onChange(o.value)}>
              <StatusBadge status={o.value} label={o.label} />
            </DropdownMenuItem>
          ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Underlined count tabs above a register table. */
export function CountTabs<K extends string>({
  tabs,
  value,
  onChange,
}: {
  /** `count` is left out when it isn't known without loading that tab. */
  tabs: { key: K; label: string; count?: number }[];
  value: K;
  onChange: (k: K) => void;
}) {
  return (
    <div role="tablist" className="flex gap-5 border-b border-line">
      {tabs.map((t) => (
        <button
          key={t.key}
          type="button"
          role="tab"
          aria-selected={value === t.key}
          onClick={() => onChange(t.key)}
          className={cn(
            "-mb-px flex items-center gap-1.5 border-b-2 pb-2 pt-1 text-[13px] font-medium transition-colors",
            value === t.key ? "border-brand-blue text-ink" : "border-transparent text-slate-600 hover:text-ink",
          )}
        >
          {t.label}
          {t.count !== undefined && (
            <span
              className={cn(
                "rounded-full px-1.5 text-[11px] font-semibold tabular-nums",
                value === t.key ? "bg-linear-to-b from-[#2a24ff] to-brand-blue text-white" : "bg-slate-100 text-slate-500",
              )}
            >
              {t.count}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="relative w-64">
      <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden />
      <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} className="pl-8" />
    </div>
  );
}

/** Low / Medium / High / Critical with a small bar glyph, so the level isn't conveyed by colour alone. */
export function LevelText({ level }: { level: string }) {
  const n = { Low: 1, Medium: 2, High: 3, Critical: 4 }[level] ?? 0;
  const color = n >= 4 ? "bg-red-600" : n === 3 ? "bg-orange-500" : n === 2 ? "bg-amber-400" : "bg-slate-400";
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px] text-slate-700">
      <span className="flex items-end gap-px" aria-hidden>
        {[1, 2, 3].map((i) => (
          <span key={i} className={cn("w-1 rounded-sm", i <= Math.min(n, 3) ? color : "bg-slate-200")} style={{ height: 4 + i * 3 }} />
        ))}
      </span>
      {level}
    </span>
  );
}
