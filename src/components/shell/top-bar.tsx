"use client";

import { BellIcon, PlusIcon } from "@phosphor-icons/react";
import { LogOut, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { UserAvatar } from "@/components/shared/indicators";
import { Kbd } from "@/components/ui/misc";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/overlays";
import { signOut } from "@/features/auth/sign-out";
import { useCan, useSession } from "@/features/auth/session-context";
import {
  notificationHref,
  useMarkAllRead,
  useMarkNotificationRead,
  useNotifications,
} from "@/features/notifications/api";
import { CommandPalette } from "@/features/search/command-palette";
import { useCreateItem } from "@/features/work-items/create-item-dialog";
import { toPlainText } from "@/lib/rich-text";
import { UserRole } from "@/lib/api/enums";
import { formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";

export function TopBar({ leading }: { leading?: ReactNode }) {
  const [searchOpen, setSearchOpen] = useState(false);
  const { openCreate } = useCreateItem();
  const canCreate = useCan("workitem.create");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <header className="relative flex h-12 shrink-0 items-center gap-2 bg-surface px-3 after:absolute after:inset-x-0 after:bottom-0 after:h-px after:bg-linear-to-r after:from-brand-periwinkle/60 after:via-line after:to-violet-300/60 md:px-4">
      {leading}
      <button
        type="button"
        onClick={() => setSearchOpen(true)}
        className="flex h-8 w-full max-w-sm items-center gap-2 rounded-control border border-line bg-canvas px-2.5 text-[13px] text-slate-500 transition-[border-color,background-color,box-shadow] hover:border-brand-200 hover:bg-surface hover:shadow-focus"
      >
        <Search className="size-4" aria-hidden />
        <span className="flex-1 text-left">Search projects, work, people…</span>
        <Kbd className="hidden sm:inline-flex">Ctrl K</Kbd>
      </button>
      {canCreate && (
        // The one call to action in the chrome: orbit gradient (Aapmor blue into violet) and a soft glow.
        <button
          type="button"
          onClick={() => openCreate()}
          className="inline-flex h-8 shrink-0 items-center gap-2 rounded-full bg-linear-to-r from-brand-blue via-[#4f2bff] to-violet-600 pl-1 pr-3.5 text-[13px] font-semibold text-white shadow-[0_4px_14px_-4px_rgb(6_0_255/0.55),inset_0_1px_0_rgb(255_255_255/0.25)] transition-[filter] duration-150 hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue focus-visible:ring-offset-2 max-sm:pr-1"
        >
          <span className="relative grid size-6 place-items-center rounded-full bg-white/20 ring-1 ring-inset ring-white/30">
            <PlusIcon weight="bold" className="size-3.5" aria-hidden />
          </span>
          <span className="relative hidden sm:inline">Create</span>
          <span className="sr-only sm:hidden">Create</span>
        </button>
      )}
      <div className="ml-auto flex items-center gap-1">
        <NotificationBell />
        <UserMenu />
      </div>
      <CommandPalette open={searchOpen} onOpenChange={setSearchOpen} />
    </header>
  );
}

function NotificationBell() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { data, isLoading } = useNotifications();
  const markRead = useMarkNotificationRead();
  const markAll = useMarkAllRead();
  const unread = data?.filter((n) => !n.isRead) ?? [];
  const recent = data?.slice(0, 8) ?? [];

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="relative rounded-full p-1.5 text-slate-600 transition-colors hover:bg-brand-50 hover:text-brand-blue data-[state=open]:bg-brand-50 data-[state=open]:text-brand-blue"
          aria-label={unread.length ? `Notifications, ${unread.length} unread` : "Notifications"}
        >
          <BellIcon weight="duotone" className="size-5" />
          {unread.length > 0 && (
            <span className="absolute right-0.5 top-0.5 flex min-w-4 items-center justify-center rounded-full bg-linear-to-b from-rose-500 to-red-600 px-1 text-[10px] font-semibold leading-4 text-white ring-2 ring-surface">
              {unread.length > 9 ? "9+" : unread.length}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-96 p-0">
        <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
          <p className="text-[13px] font-semibold">Notifications</p>
          {unread.length > 0 && (
            <button
              type="button"
              className="text-xs text-brand-blue hover:underline disabled:opacity-50"
              disabled={markAll.isPending}
              onClick={() => markAll.mutate(unread.map((n) => n.id))}
            >
              Mark all as read
            </button>
          )}
        </div>
        <ul className="max-h-96 overflow-y-auto">
          {isLoading && <li className="px-4 py-6 text-center text-[13px] text-slate-500">Loading…</li>}
          {!isLoading && recent.length === 0 && (
            <li className="px-4 py-8 text-center text-[13px] text-slate-500">You&apos;re all caught up.</li>
          )}
          {recent.map((n) => {
            const href = notificationHref(n);
            return (
              <li key={n.id}>
                <button
                  type="button"
                  onClick={() => {
                    if (!n.isRead) markRead.mutate(n.id);
                    if (href) {
                      setOpen(false);
                      router.push(href);
                    }
                  }}
                  className={cn(
                    "flex w-full gap-3 border-b border-slate-100 px-4 py-2.5 text-left hover:bg-slate-50",
                    !n.isRead && "bg-brand-50/40",
                  )}
                >
                  <span
                    className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.isRead ? "bg-transparent" : "bg-brand-blue")}
                    aria-hidden
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-medium text-slate-900">{n.title}</span>
                    <span className="line-clamp-2 block text-[13px] text-slate-600">{toPlainText(n.message)}</span>
                    <span className="mt-0.5 block text-xs text-slate-400">{formatRelative(n.createdAt)}</span>
                  </span>
                  {!n.isRead && <span className="sr-only">Unread</span>}
                </button>
              </li>
            );
          })}
        </ul>
        <div className="px-4 py-2 text-center">
          <Link href="/notifications" onClick={() => setOpen(false)} className="text-xs text-brand-blue hover:underline">
            View all notifications
          </Link>
        </div>
      </PopoverContent>
    </Popover>
  );
}

function UserMenu() {
  const user = useSession();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" className="rounded-full p-0.5 hover:ring-2 hover:ring-slate-200" aria-label="Account menu">
          <UserAvatar name={user.fullName} id={user.id} size="md" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <div className="flex items-center gap-2.5 px-2 py-2">
          <UserAvatar name={user.fullName} id={user.id} size="lg" />
          <div className="min-w-0">
            <p className="truncate text-[13px] font-semibold text-slate-900">{user.fullName}</p>
            <p className="truncate text-xs text-slate-500">
              {UserRole.label(user.role)}, signed in as {user.userName}
            </p>
          </div>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuLabel>Signed in until {new Date(user.expiresAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</DropdownMenuLabel>
        <DropdownMenuItem asChild>
          <Link href="/">My work</Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/change-password">Change password</Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={signOut}>
          <LogOut aria-hidden />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
