"use client";

import {
  addDays,
  addMonths,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  isValid,
  isWeekend,
  parseISO,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/overlays";
import { cn } from "@/lib/utils";

const WEEK = { weekStartsOn: 1 as const }; // Monday first

function toDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const d = parseISO(value.slice(0, 10));
  return isValid(d) ? d : null;
}
const toValue = (d: Date) => format(d, "yyyy-MM-dd");

const fieldClass =
  "flex h-8 w-full items-center gap-2 rounded-control border border-line bg-surface px-2.5 text-left text-[13px] text-slate-900 shadow-control transition-[border-color,box-shadow] duration-150 hover:border-slate-300 focus-visible:border-brand-blue focus-visible:shadow-focus focus-visible:outline-none data-[state=open]:border-brand-blue data-[state=open]:shadow-focus disabled:cursor-not-allowed disabled:bg-canvas disabled:text-slate-500 disabled:shadow-none data-invalid:border-red-500";
const ghostClass =
  "flex h-7 w-full items-center gap-2 rounded px-2 text-left text-[13px] text-slate-900 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/40 disabled:cursor-default disabled:hover:bg-transparent";

/**
 * Date field with a month grid. Values are "YYYY-MM-DD" strings ("" for none).
 * Keyboard in the grid: arrows move a day or a week, Page Up/Down a month, Home/End the week,
 * Enter picks, Escape closes. Weekends are muted, and picking one shows a short note.
 */
export function DatePicker({
  id,
  value,
  onChange,
  min,
  max,
  placeholder = "Pick a date",
  disabled,
  invalid,
  clearable = true,
  variant = "field",
  label,
  className,
}: {
  id?: string;
  value: string | null | undefined;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
  placeholder?: string;
  disabled?: boolean;
  invalid?: boolean;
  clearable?: boolean;
  variant?: "field" | "ghost";
  label?: string;
  className?: string;
}) {
  const selected = toDate(value);
  const minD = toDate(min);
  const maxD = toDate(max);
  const [open, setOpen] = useState(false);
  const [focus, setFocus] = useState<Date>(() => selected ?? new Date());
  const grid = useRef<HTMLDivElement>(null);

  const days = useMemo(() => {
    const start = startOfWeek(startOfMonth(focus), WEEK);
    const end = endOfWeek(endOfMonth(focus), WEEK);
    const out: Date[] = [];
    for (let d = start; d <= end; d = addDays(d, 1)) out.push(d);
    return out;
  }, [focus]);

  // Move keyboard focus to the focused day whenever it changes while open.
  useEffect(() => {
    if (!open) return;
    const el = grid.current?.querySelector<HTMLButtonElement>(`[data-day="${toValue(focus)}"]`);
    el?.focus({ preventScroll: true });
  }, [focus, open]);

  const outOfRange = (d: Date) => (minD && d < minD) || (maxD && d > maxD);

  const pick = (d: Date) => {
    if (outOfRange(d)) return;
    onChange(toValue(d));
    setOpen(false);
  };

  const onKey = (e: React.KeyboardEvent) => {
    const moves: Record<string, () => Date> = {
      ArrowLeft: () => addDays(focus, -1),
      ArrowRight: () => addDays(focus, 1),
      ArrowUp: () => addDays(focus, -7),
      ArrowDown: () => addDays(focus, 7),
      PageUp: () => addMonths(focus, -1),
      PageDown: () => addMonths(focus, 1),
      Home: () => startOfWeek(focus, WEEK),
      End: () => endOfWeek(focus, WEEK),
    };
    const move = moves[e.key];
    if (move) {
      e.preventDefault();
      setFocus(move());
    }
  };

  const weekend = selected && isWeekend(selected);

  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) setFocus(selected ?? new Date());
      }}
    >
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          // aria-invalid isn't valid on a button, so the error state goes in the label for screen readers
          // and in data-invalid for the red border.
          aria-label={label ? `${label}: ${selected ? format(selected, "EEEE d MMMM yyyy") : "none"}${invalid ? ", invalid" : ""}` : undefined}
          data-invalid={invalid || undefined}
          disabled={disabled}
          className={cn(variant === "field" ? fieldClass : ghostClass, className)}
        >
          {variant === "field" && <CalendarDays className="size-3.5 shrink-0 text-slate-400" aria-hidden />}
          <span className={cn("min-w-0 flex-1 truncate tabular-nums", !selected && "text-slate-400")}>
            {selected ? format(selected, "EEE d MMM yyyy") : placeholder}
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[17.5rem] p-3">
        <div className="mb-2 flex items-center justify-between">
          <button
            type="button"
            className="rounded-control p-1 text-slate-600 hover:bg-canvas"
            onClick={() => setFocus(addMonths(focus, -1))}
            aria-label="Previous month"
          >
            <ChevronLeft className="size-4" aria-hidden />
          </button>
          <p className="text-[14px] font-semibold text-ink" aria-live="polite">
            {format(focus, "MMMM yyyy")}
          </p>
          <button
            type="button"
            className="rounded-control p-1 text-slate-600 hover:bg-canvas"
            onClick={() => setFocus(addMonths(focus, 1))}
            aria-label="Next month"
          >
            <ChevronRight className="size-4" aria-hidden />
          </button>
        </div>
        <div role="grid" aria-label={format(focus, "MMMM yyyy")} ref={grid} onKeyDown={onKey}>
          <div role="row" className="grid grid-cols-7 text-center text-[11px] text-slate-500">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d, i) => (
              <span key={d} role="columnheader" aria-label={d} className={cn("py-1", i >= 5 && "text-slate-400")}>
                {d.slice(0, 2)}
              </span>
            ))}
          </div>
          {Array.from({ length: days.length / 7 }, (_, w) => (
            <div role="row" key={w} className="grid grid-cols-7">
              {days.slice(w * 7, w * 7 + 7).map((d) => {
                const isSel = selected && isSameDay(d, selected);
                const isFocus = isSameDay(d, focus);
                const inMonth = isSameMonth(d, focus);
                const off = outOfRange(d);
                return (
                  <span role="gridcell" key={d.toISOString()} aria-selected={isSel || undefined}>
                    <button
                      type="button"
                      data-day={toValue(d)}
                      tabIndex={isFocus ? 0 : -1}
                      disabled={!!off}
                      onClick={() => pick(d)}
                      aria-label={format(d, "EEEE d MMMM yyyy")}
                      className={cn(
                        "grid h-8 w-full place-items-center rounded-control text-[13px] tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-brand-blue",
                        isSel
                          ? "bg-linear-to-b from-[#2a24ff] to-brand-blue font-semibold text-white shadow-control-inset"
                          : isSameDay(d, new Date())
                            ? "font-semibold text-brand-blue ring-1 ring-inset ring-brand-200 hover:bg-brand-50"
                            : "hover:bg-canvas",
                        !isSel && !inMonth && "text-slate-300",
                        !isSel && inMonth && isWeekend(d) && "text-slate-400",
                        off && "cursor-not-allowed opacity-40",
                      )}
                    >
                      {format(d, "d")}
                    </button>
                  </span>
                );
              })}
            </div>
          ))}
        </div>
        {weekend && <p className="mt-2 text-[12px] text-amber-800">{format(selected, "EEEE")} is not a working day.</p>}
        <div className="mt-2 flex items-center justify-between border-t border-line pt-2">
          <button type="button" className="rounded-control px-2 py-1 text-[13px] text-brand-blue hover:bg-canvas" onClick={() => pick(new Date())}>
            Today
          </button>
          {clearable && selected && (
            <button
              type="button"
              className="flex items-center gap-1 rounded-control px-2 py-1 text-[13px] text-slate-600 hover:bg-canvas"
              onClick={() => {
                onChange("");
                setOpen(false);
              }}
            >
              <X className="size-3.5" aria-hidden /> Clear
            </button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** Monday–Friday days from start to end inclusive. */
export function workingDaysBetween(start: string, end: string): number | null {
  const a = toDate(start);
  const b = toDate(end);
  if (!a || !b || b < a) return null;
  let n = 0;
  for (let d = a; d <= b; d = addDays(d, 1)) if (!isWeekend(d)) n++;
  return n;
}
