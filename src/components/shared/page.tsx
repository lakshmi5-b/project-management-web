"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/overlays";
import type { AppIcon } from "@/lib/ui/icons";
import { SECTION_GRADIENT, sectionForPath } from "@/lib/ui/sections";
import { toneWash, type Tone } from "@/lib/ui/semantic";
import { cn } from "@/lib/utils";

export interface Crumb {
  label: string;
  href?: string;
}

export function PageHeader({
  title,
  crumbs,
  actions,
  children,
  className,
  icon = true,
}: {
  title: ReactNode;
  crumbs?: Crumb[];
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
  /** Show the section's icon tile (from the URL) before the title. Pass false to hide it. */
  icon?: boolean;
}) {
  const pathname = usePathname();
  const section = icon ? sectionForPath(pathname) : null;
  const SectionIcon = section?.icon;
  return (
    <header className={cn("px-6 pb-3 pt-5", className)}>
      {crumbs && crumbs.length > 0 && (
        <nav aria-label="Breadcrumb" className="mb-1.5">
          <ol className="flex flex-wrap items-center gap-1 text-[13px] text-slate-500">
            {crumbs.map((c, i) => (
              <li key={`${c.label}-${i}`} className="flex items-center gap-1">
                {i > 0 && <ChevronRight className="size-3.5 text-slate-400" aria-hidden />}
                {c.href ? (
                  <Link href={c.href} className="rounded-control transition-colors hover:text-brand-blue">
                    {c.label}
                  </Link>
                ) : (
                  <span>{c.label}</span>
                )}
              </li>
            ))}
          </ol>
        </nav>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="flex min-w-0 items-center gap-3 text-[24px] font-semibold leading-8 tracking-[-0.01em] text-ink">
          {section && SectionIcon && (
            <span
              className={cn(
                "inline-flex size-9 shrink-0 items-center justify-center rounded-card bg-linear-to-br text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.2),0_4px_10px_-3px_rgb(9_19_37/0.3)]",
                SECTION_GRADIENT[section.tone],
              )}
              aria-hidden
            >
              <SectionIcon className="size-[22px]" />
            </span>
          )}
          <span className="min-w-0">{title}</span>
        </h1>
        {actions && <div className="flex items-center gap-2">{actions}</div>}
      </div>
      {children}
    </header>
  );
}

export function Panel({
  title,
  icon: Icon,
  tone = "blue",
  actions,
  children,
  className,
  bodyClassName,
}: {
  title?: ReactNode;
  /** Optional icon chip before the title, filled with `tone`'s gradient. */
  icon?: AppIcon;
  tone?: Tone;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={cn("rounded-card border border-line bg-surface", className)}>
      {(title || actions) && (
        <div className="flex items-center justify-between gap-2 border-b border-line bg-linear-to-b from-canvas/60 to-surface px-4 py-2.5">
          {title && (
            <h2 className="flex items-center gap-2 text-[14px] font-semibold tracking-[-0.005em] text-ink">
              {Icon && (
                <span
                  className={cn(
                    "inline-flex size-6 shrink-0 items-center justify-center rounded-control bg-linear-to-br text-white shadow-control-inset",
                    toneWash[tone].icon,
                  )}
                  aria-hidden
                >
                  <Icon className="size-4" />
                </span>
              )}
              {title}
            </h2>
          )}
          {actions}
        </div>
      )}
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}

/**
 * A short run of facts about one thing (author, time, count). Items are spaced apart rather than
 * joined with "·", so each one reads on its own and wraps cleanly.
 */
export function Meta({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn("inline-flex flex-wrap items-center gap-x-3 gap-y-0.5", className)}>{children}</span>;
}

/** Label/value row used on detail sidebars. */
export function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[110px_1fr] items-center gap-2 py-1.5 text-[13px]">
      <dt className="text-slate-500">{label}</dt>
      <dd className="min-w-0 text-slate-900">{children}</dd>
    </div>
  );
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "Delete",
  danger = true,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => Promise<unknown> | void;
}) {
  const [pending, setPending] = useState(false);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        size="sm"
        title={title}
        footer={
          <>
            <Button onClick={() => onOpenChange(false)} disabled={pending}>
              Cancel
            </Button>
            <Button
              variant={danger ? "danger" : "primary"}
              loading={pending}
              onClick={async () => {
                setPending(true);
                try {
                  await onConfirm();
                  onOpenChange(false);
                } catch {
                  // Mutations report their own errors (toast); stay open so the user can retry.
                } finally {
                  setPending(false);
                }
              }}
            >
              {confirmLabel}
            </Button>
          </>
        }
      >
        <div className="text-[13px] text-slate-700">{description}</div>
      </DialogContent>
    </Dialog>
  );
}
