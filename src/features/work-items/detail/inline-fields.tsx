"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Combobox, type ComboOption } from "@/components/ui/combobox";
import { DatePicker } from "@/components/ui/date-picker";
import { RichText, RichTextEditor } from "@/components/ui/rich-text";
import { isEmptyRichText } from "@/lib/rich-text";
import { cn } from "@/lib/utils";

const ghost =
  "min-h-7 w-full rounded px-2 py-1 text-[13px] text-slate-900 transition-colors hover:bg-slate-100 focus-visible:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/40 disabled:cursor-default disabled:hover:bg-transparent";

/** Searchable picker styled as a value until hovered. Saves on choose. */
export function InlineSelect({
  value,
  onChange,
  options,
  disabled,
  label,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  options: ComboOption[];
  disabled?: boolean;
  label: string;
  /** Shown when empty, and offered as the first choice to clear the value. */
  placeholder?: string;
}) {
  return (
    <Combobox
      variant="ghost"
      label={label}
      value={value}
      onChange={onChange}
      options={options}
      disabled={disabled}
      noneLabel={placeholder}
      placeholder={placeholder ?? "None"}
      searchPlaceholder={`Search ${label.toLowerCase()}`}
    />
  );
}

/** Single-line text/number that commits on Enter or blur, reverts on Escape. */
export function InlineInput({
  value,
  onCommit,
  label,
  placeholder = "None",
  type = "text",
  disabled,
  validate,
  className,
  display,
}: {
  value: string;
  onCommit: (value: string) => void;
  label: string;
  placeholder?: string;
  type?: "text" | "number" | "date";
  disabled?: boolean;
  validate?: (value: string) => string | null;
  className?: string;
  display?: ReactNode;
}) {
  const [draft, setDraft] = useState(value);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Keep the draft in sync when the saved value changes underneath (e.g. after refetch).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!editing) setDraft(value);
  }, [value, editing]);

  const commit = () => {
    const next = draft.trim();
    const problem = validate?.(next) ?? null;
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    setEditing(false);
    if (next !== value) onCommit(next);
  };

  if (type === "date") {
    return (
      <DatePicker
        variant="ghost"
        label={label}
        value={value}
        disabled={disabled}
        placeholder={placeholder}
        onChange={onCommit}
        className={className}
      />
    );
  }

  if (!editing) {
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={() => setEditing(true)}
        className={cn(ghost, "text-left", !value && "text-slate-400", className)}
        aria-label={`${label}: ${value || placeholder}. Edit`}
      >
        {value ? (display ?? value) : placeholder}
      </button>
    );
  }

  return (
    <div>
      <input
        autoFocus
        aria-label={label}
        type={type === "number" ? "text" : type}
        inputMode={type === "number" ? "decimal" : undefined}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
          if (e.key === "Escape") {
            setDraft(value);
            setError(null);
            setEditing(false);
          }
        }}
        aria-invalid={error ? true : undefined}
        className={cn(
          "h-8 w-full rounded border border-brand-blue bg-surface px-2 text-[13px] outline-none ring-2 ring-brand-blue/20",
          error && "border-red-500 ring-red-500/20",
          className,
        )}
      />
      {error && <p className="mt-1 px-1 text-xs text-red-600">{error}</p>}
    </div>
  );
}

/** Rich text with explicit Save / Cancel (description). Click the text to edit it. */
export function InlineRichText({
  value,
  onSave,
  label,
  placeholder,
  disabled,
  saving,
}: {
  value: string;
  onSave: (html: string) => Promise<unknown> | void;
  label: string;
  placeholder: string;
  disabled?: boolean;
  saving?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const empty = isEmptyRichText(value);

  const save = async () => {
    try {
      await onSave(isEmptyRichText(draft) ? "" : draft);
    } catch {
      return; // the mutation already reported the error; keep the draft open
    }
    setEditing(false);
  };

  if (!editing) {
    return (
      <div
        role={disabled ? undefined : "button"}
        tabIndex={disabled ? undefined : 0}
        aria-label={disabled ? undefined : `${label}. Edit`}
        onClick={(e) => {
          // Links in the text stay clickable; anything else starts editing.
          if (disabled || (e.target as HTMLElement).closest("a")) return;
          setDraft(value);
          setEditing(true);
        }}
        onKeyDown={(e) => {
          if (disabled || (e.key !== "Enter" && e.key !== " ")) return;
          e.preventDefault();
          setDraft(value);
          setEditing(true);
        }}
        className={cn("rounded px-2 py-1.5", !disabled && "transition-colors hover:bg-slate-100")}
      >
        {empty ? <p className="text-[13px] leading-6 text-slate-400">{placeholder}</p> : <RichText value={value} />}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2 pl-2">
      <RichTextEditor
        label={label}
        value={draft}
        onChange={setDraft}
        placeholder={placeholder}
        autoFocus
        minHeight={140}
        onSubmit={() => void save()}
        onCancel={() => setEditing(false)}
      />
      <div className="flex gap-2">
        <Button size="sm" variant="primary" loading={saving} onClick={save}>
          Save
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
          Cancel
        </Button>
        <span className="ml-auto self-center text-xs text-slate-400">Ctrl+Enter to save</span>
      </div>
    </div>
  );
}
