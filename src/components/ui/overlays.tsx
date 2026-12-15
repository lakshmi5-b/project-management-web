"use client";

import { Dialog as D, DropdownMenu as DM, Popover as P, Tooltip as T } from "radix-ui";
import { X } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

/* ---------------------------------- Dialog --------------------------------- */

export const Dialog = D.Root;
export const DialogTrigger = D.Trigger;
export const DialogClose = D.Close;

interface DialogContentProps extends ComponentProps<typeof D.Content> {
  title: string;
  description?: ReactNode;
  size?: "sm" | "md" | "lg" | "xl";
  footer?: ReactNode;
}

const dialogSizes = { sm: "max-w-md", md: "max-w-lg", lg: "max-w-2xl", xl: "max-w-4xl" };

/**
 * Escape inside a rich text editor belongs to the editor (close the mention list, stop editing), so
 * it must not also close the dialog or panel around it and throw the draft away.
 */
export function keepOpenWhileEditing(event: KeyboardEvent) {
  const editor = event.target instanceof Element ? event.target.closest(".rich-text-editor") : null;
  if (!editor) return;
  event.preventDefault();
  // preventDefault also hides the key from the editor, so hand it over explicitly.
  editor.dispatchEvent(new CustomEvent(RICH_TEXT_ESCAPE));
}

export const RICH_TEXT_ESCAPE = "rich-text-escape";

export function DialogContent({
  title,
  description,
  size = "md",
  footer,
  className,
  children,
  onEscapeKeyDown,
  ...props
}: DialogContentProps) {
  return (
    <D.Portal>
      <D.Overlay className="fixed inset-0 z-50 bg-brand-navy/35 backdrop-blur-[2px] animate-fade-in" />
      <D.Content
        className={cn(
          "fixed left-1/2 top-[8vh] z-50 flex max-h-[84vh] w-[calc(100vw-2rem)] -translate-x-1/2 flex-col overflow-hidden rounded-dialog bg-surface shadow-dialog animate-dialog-in focus:outline-none",
          dialogSizes[size],
          className,
        )}
        onEscapeKeyDown={(e) => {
          keepOpenWhileEditing(e);
          onEscapeKeyDown?.(e);
        }}
        {...props}
      >
        {/* A thin orbit-gradient edge: the one brand flourish on floating panels. */}
        <div className="h-0.5 shrink-0 bg-brand-gradient" aria-hidden />
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-3.5">
          <div>
            <D.Title className="text-[17px] font-semibold tracking-[-0.01em] text-ink">{title}</D.Title>
            {description ? (
              <D.Description className="mt-0.5 text-[13px] text-slate-500">{description}</D.Description>
            ) : (
              <D.Description className="sr-only">{title}</D.Description>
            )}
          </div>
          <D.Close
            className="-mr-1 rounded-control p-1 text-slate-500 transition-colors hover:bg-slate-100 hover:text-ink"
            aria-label="Close"
          >
            <X className="size-4" />
          </D.Close>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && (
          <div className="flex items-center justify-end gap-2 border-t border-line bg-canvas/70 px-5 py-3">
            {footer}
          </div>
        )}
      </D.Content>
    </D.Portal>
  );
}

/* ------------------------------- Dropdown menu ------------------------------ */

export const DropdownMenu = DM.Root;
export const DropdownMenuTrigger = DM.Trigger;
export const DropdownMenuGroup = DM.Group;
export const DropdownMenuSub = DM.Sub;

export function DropdownMenuContent({
  className,
  sideOffset = 4,
  align = "start",
  ...props
}: ComponentProps<typeof DM.Content>) {
  return (
    <DM.Portal>
      <DM.Content
        sideOffset={sideOffset}
        align={align}
        className={cn(
          "z-50 min-w-44 origin-(--radix-dropdown-menu-content-transform-origin) overflow-hidden rounded-card bg-surface p-1 text-[13px] shadow-popover animate-scale-in",
          className,
        )}
        {...props}
      />
    </DM.Portal>
  );
}

export function DropdownMenuItem({
  className,
  danger,
  ...props
}: ComponentProps<typeof DM.Item> & { danger?: boolean }) {
  return (
    <DM.Item
      className={cn(
        "flex cursor-default select-none items-center gap-2 rounded-control px-2 py-1.5 outline-none transition-colors data-[disabled]:pointer-events-none data-[disabled]:opacity-50 data-[highlighted]:bg-brand-50 data-[highlighted]:text-ink [&_svg]:size-4 [&_svg]:text-slate-500 data-[highlighted]:[&_svg]:text-brand-blue",
        danger && "text-red-700 data-[highlighted]:bg-red-50 [&_svg]:text-red-600",
        className,
      )}
      {...props}
    />
  );
}

export function DropdownMenuLabel({ className, ...props }: ComponentProps<typeof DM.Label>) {
  return (
    <DM.Label
      className={cn("px-2 pb-1 pt-1.5 text-[12px] font-medium text-slate-500", className)}
      {...props}
    />
  );
}

export function DropdownMenuSeparator({ className, ...props }: ComponentProps<typeof DM.Separator>) {
  return <DM.Separator className={cn("-mx-1 my-1 h-px bg-line", className)} {...props} />;
}

export function DropdownMenuSubTrigger({ className, ...props }: ComponentProps<typeof DM.SubTrigger>) {
  return (
    <DM.SubTrigger
      className={cn(
        "flex cursor-default select-none items-center gap-2 rounded-control px-2 py-1.5 outline-none transition-colors data-[highlighted]:bg-brand-50 data-[state=open]:bg-brand-50 [&_svg]:size-4 [&_svg]:text-slate-500",
        className,
      )}
      {...props}
    />
  );
}

export function DropdownMenuSubContent({ className, ...props }: ComponentProps<typeof DM.SubContent>) {
  return (
    <DM.Portal>
      <DM.SubContent
        className={cn(
          "z-50 min-w-44 origin-(--radix-dropdown-menu-content-transform-origin) rounded-card bg-surface p-1 text-[13px] shadow-popover animate-scale-in",
          className,
        )}
        {...props}
      />
    </DM.Portal>
  );
}

/* --------------------------------- Popover --------------------------------- */

export const Popover = P.Root;
export const PopoverTrigger = P.Trigger;
export const PopoverAnchor = P.Anchor;
export const PopoverClose = P.Close;

export function PopoverContent({
  className,
  sideOffset = 4,
  align = "start",
  ...props
}: ComponentProps<typeof P.Content>) {
  return (
    <P.Portal>
      <P.Content
        sideOffset={sideOffset}
        align={align}
        className={cn(
          "z-50 origin-(--radix-popover-content-transform-origin) rounded-card bg-surface p-3 text-[13px] shadow-popover animate-scale-in focus:outline-none",
          className,
        )}
        {...props}
      />
    </P.Portal>
  );
}

/* --------------------------------- Tooltip --------------------------------- */

export const TooltipProvider = T.Provider;

export function Tooltip({
  content,
  children,
  side = "top",
}: {
  content: ReactNode;
  children: ReactNode;
  side?: "top" | "bottom" | "left" | "right";
}) {
  if (!content) return <>{children}</>;
  return (
    <T.Root>
      <T.Trigger asChild>{children}</T.Trigger>
      <T.Portal>
        <T.Content
          side={side}
          sideOffset={6}
          className="z-50 max-w-64 origin-(--radix-tooltip-content-transform-origin) rounded-control bg-brand-navy px-2 py-1 text-xs font-medium text-white shadow-popover animate-scale-in"
        >
          {content}
          <T.Arrow className="fill-brand-navy" width={10} height={5} />
        </T.Content>
      </T.Portal>
    </T.Root>
  );
}
