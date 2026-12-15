import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

const controlBase =
  "w-full rounded-control border border-line bg-surface px-2.5 text-[13px] text-slate-900 shadow-control transition-[border-color,box-shadow] duration-150 hover:border-slate-300 focus-visible:border-brand-blue focus-visible:shadow-focus focus-visible:outline-none disabled:cursor-not-allowed disabled:bg-canvas disabled:text-slate-500 disabled:shadow-none aria-invalid:border-red-500 aria-invalid:focus-visible:shadow-[0_0_0_3px_rgb(239_68_68/0.15)]";

export function Input({ className, ...props }: Readonly<ComponentProps<"input">>) {
  return <input className={cn(controlBase, "h-8", className)} {...props} />;
}

export function Textarea({ className, ...props }: Readonly<ComponentProps<"textarea">>) {
  return <textarea className={cn(controlBase, "min-h-20 py-1.5 leading-5", className)} {...props} />;
}

/** Styled like every other dropdown; see ./select. */
export { Select } from "./select";

/** Always tied to its control with `htmlFor`. */
export function Label({ className, htmlFor, ...props }: Readonly<ComponentProps<"label"> & { htmlFor: string }>) {
  return <label htmlFor={htmlFor} className={cn("text-[13px] font-medium text-slate-700", className)} {...props} />;
}

interface FieldProps {
  label: string;
  htmlFor: string;
  required?: boolean;
  error?: string;
  hint?: ReactNode;
  className?: string;
  children: ReactNode;
}

export function Field({ label, htmlFor, required, error, hint, className, children }: Readonly<FieldProps>) {
  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <Label htmlFor={htmlFor}>
        {label}
        {required && (
          <span className="ml-0.5 text-red-600" aria-hidden>
            *
          </span>
        )}
      </Label>
      {children}
      <FieldNote id={`${htmlFor}-error`} error={error} hint={hint} />
    </div>
  );
}

/** The error when there is one, otherwise the hint. */
function FieldNote({ id, error, hint }: Readonly<{ id: string; error?: string; hint?: ReactNode }>) {
  if (error) {
    return (
      <p id={id} className="text-xs text-red-600">
        {error}
      </p>
    );
  }
  if (hint) return <p className="text-xs text-slate-500">{hint}</p>;
  return null;
}

export function Checkbox({ className, ...props }: Readonly<Omit<ComponentProps<"input">, "type">>) {
  return (
    <input
      type="checkbox"
      className={cn("size-4 cursor-pointer rounded border-slate-300 accent-brand-blue", className)}
      {...props}
    />
  );
}
