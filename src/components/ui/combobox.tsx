"use client";

import { Command } from "cmdk";
import { Check, ChevronsUpDown } from "lucide-react";
import { useId, useMemo, useState, type ReactNode } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/overlays";
import { cn } from "@/lib/utils";

export interface ComboOption {
  value: string;
  label: string;
  /** Second line in the list, e.g. a role or a code. */
  description?: string;
  /** Leading visual, e.g. an avatar or type icon. */
  icon?: ReactNode;
  /** Extra words that should match a search (codes, emails). */
  keywords?: string[];
  /** Optional heading the option is listed under. */
  group?: string;
}

const fieldClass =
  "flex h-8 w-full items-center gap-2 rounded-control border border-line bg-surface px-2.5 text-left text-[13px] text-slate-900 shadow-control transition-[border-color,box-shadow] duration-150 hover:border-slate-300 focus-visible:border-brand-blue focus-visible:shadow-focus focus-visible:outline-none data-[state=open]:border-brand-blue data-[state=open]:shadow-focus disabled:cursor-not-allowed disabled:bg-canvas disabled:text-slate-500 disabled:shadow-none aria-invalid:border-red-500";
const ghostClass =
  "flex h-7 w-full items-center gap-2 rounded px-2 text-left text-[13px] text-slate-900 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/40 disabled:cursor-default disabled:hover:bg-transparent";

/**
 * Searchable single choice: users, sprints, releases, parents, projects. Keyboard: type to filter,
 * arrows to move, Enter to choose, Escape to close. The search box appears once there are more than
 * six options; short lists open straight to the choices.
 */
export function Combobox({
  id,
  value,
  onChange,
  options,
  placeholder = "Select",
  searchPlaceholder = "Search",
  emptyText = "Nothing matches",
  noneLabel,
  disabled,
  invalid,
  variant = "field",
  label,
  className,
  contentClassName,
  onOpenChange,
}: Readonly<{
  id?: string;
  value: string;
  onChange: (value: string) => void;
  options: ComboOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  /** Adds a first choice that clears the value, with this label (e.g. "Unassigned"). */
  noneLabel?: string;
  disabled?: boolean;
  invalid?: boolean;
  /** "field" inside forms; "ghost" for inline editing on detail panels. */
  variant?: "field" | "ghost";
  /** Accessible name when there's no visible <label for={id}>. */
  label?: string;
  className?: string;
  contentClassName?: string;
  /** Told when the list opens or closes (Select uses the close to report a blur). */
  onOpenChange?: (open: boolean) => void;
}>) {
  const [open, setOpenState] = useState(false);
  const setOpen = (next: boolean) => {
    setOpenState(next);
    onOpenChange?.(next);
  };
  const listId = useId();
  const selected = options.find((o) => o.value === value);
  const searchable = options.length > 6;

  const groups = useMemo(() => {
    const map = new Map<string, ComboOption[]>();
    for (const o of options) {
      const g = o.group ?? "";
      map.set(g, [...(map.get(g) ?? []), o]);
    }
    return [...map.entries()];
  }, [options]);

  const choose = (v: string) => {
    setOpen(false);
    if (v !== value) onChange(v);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-haspopup="listbox"
          aria-controls={listId}
          aria-label={label}
          aria-invalid={invalid || undefined}
          disabled={disabled}
          className={cn(variant === "field" ? fieldClass : ghostClass, className)}
        >
          {selected?.icon}
          <span className={cn("min-w-0 flex-1 truncate", !selected && "text-slate-400")}>
            {triggerText(selected, value === "" ? noneLabel : undefined, placeholder)}
          </span>
          {variant === "field" && <ChevronsUpDown className="size-3.5 shrink-0 text-slate-400" aria-hidden />}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className={cn("w-[var(--radix-popover-trigger-width)] min-w-56 p-0", contentClassName)}
      >
        <Command loop className="flex flex-col">
          {searchable && (
            <Command.Input
              placeholder={searchPlaceholder}
              className="h-9 border-b border-line bg-transparent px-3 text-[13px] outline-none placeholder:text-slate-400"
            />
          )}
          <Command.List id={listId} className="max-h-64 overflow-y-auto p-1">
            <Command.Empty className="px-3 py-4 text-center text-[13px] text-slate-500">{emptyText}</Command.Empty>
            {noneLabel && (
              <Item selected={value === ""} onSelect={() => choose("")} label={noneLabel} search={noneLabel} />
            )}
            {groups.map(([group, opts]) => (
              <Command.Group
                key={group || "_"}
                heading={group || undefined}
                className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:text-[12px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-slate-500"
              >
                {opts.map((o) => (
                  <Item
                    key={o.value}
                    selected={o.value === value}
                    onSelect={() => choose(o.value)}
                    label={o.label}
                    description={o.description}
                    icon={o.icon}
                    search={[o.label, o.description, ...(o.keywords ?? []), o.value].filter(Boolean).join(" ")}
                  />
                ))}
              </Command.Group>
            ))}
          </Command.List>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

/** What the closed control shows: the chosen option, else the "none" label for an empty value, else the placeholder. */
function triggerText(selected: ComboOption | undefined, emptyLabel: string | undefined, placeholder: string): string {
  if (selected) return selected.label;
  if (emptyLabel) return emptyLabel;
  return placeholder;
}

function Item({
  selected,
  onSelect,
  label,
  description,
  icon,
  search,
}: Readonly<{
  selected: boolean;
  onSelect: () => void;
  label: string;
  description?: string;
  icon?: ReactNode;
  search: string;
}>) {
  return (
    <Command.Item
      value={search}
      onSelect={onSelect}
      className="flex cursor-default select-none items-center gap-2 rounded px-2 py-1.5 text-[13px] text-slate-800 outline-none transition-colors data-[selected=true]:bg-brand-50 data-[selected=true]:text-ink"
    >
      {icon}
      <span className="min-w-0 flex-1">
        <span className="block truncate">{label}</span>
        {description && <span className="block truncate text-[12px] text-slate-500">{description}</span>}
      </span>
      <Check className={cn("size-3.5 shrink-0 text-brand-blue", selected ? "opacity-100" : "opacity-0")} aria-hidden />
    </Command.Item>
  );
}
