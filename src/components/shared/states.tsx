"use client";

import { LockKeyIcon, WarningIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/misc";
import { ApiError, errorMessage } from "@/lib/api/client";
import type { AppIcon } from "@/lib/ui/icons";
import { cn } from "@/lib/utils";

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon?: AppIcon;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center px-6 py-12 text-center", className)}>
      {Icon && (
        <span
          className="mb-4 inline-flex size-12 items-center justify-center rounded-full bg-linear-to-b from-brand-50 to-brand-100/60 ring-1 ring-inset ring-brand-blue/10"
          aria-hidden
        >
          <Icon className="size-6 text-brand-blue" />
        </span>
      )}
      <p className="text-[15px] font-semibold text-ink">{title}</p>
      {description && <p className="mt-1 max-w-sm text-[13px] text-slate-500">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({
  error,
  onRetry,
  className,
}: {
  error: unknown;
  onRetry?: () => void;
  className?: string;
}) {
  const forbidden = error instanceof ApiError && error.status === 403;
  const Icon = forbidden ? LockKeyIcon : WarningIcon;
  return (
    <div role="alert" className={cn("flex flex-col items-center justify-center px-6 py-12 text-center", className)}>
      <span
        className={cn(
          "mb-4 inline-flex size-12 items-center justify-center rounded-full ring-1 ring-inset",
          forbidden ? "bg-slate-100 ring-slate-500/10" : "bg-amber-50 ring-amber-600/15",
        )}
        aria-hidden
      >
        <Icon weight="duotone" className={cn("size-6", forbidden ? "text-slate-500" : "text-amber-600")} />
      </span>
      <p className="text-[15px] font-semibold text-ink">
        {forbidden ? "You don't have access to this" : "Couldn't load this"}
      </p>
      <p className="mt-1 max-w-md text-[13px] text-slate-500">{errorMessage(error)}</p>
      {onRetry && !forbidden && (
        <Button className="mt-4" size="sm" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

export function TableSkeleton({ rows = 6, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div className="divide-y divide-slate-100" aria-busy aria-label="Loading">
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="flex items-center gap-4 px-3 py-2.5">
          {Array.from({ length: cols }).map((__, c) => (
            <Skeleton key={c} className={cn("h-3.5", c === 1 ? "flex-1" : "w-20")} />
          ))}
        </div>
      ))}
    </div>
  );
}

/** Inline note for something the backend doesn't support yet. Plain, not alarming. */
export function LimitationNote({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p
      className={cn(
        "rounded-card border border-line border-l-2 border-l-brand-periwinkle bg-canvas px-3 py-2 text-xs text-slate-600",
        className,
      )}
    >
      {children}
    </p>
  );
}
