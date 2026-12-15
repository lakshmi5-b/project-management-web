"use client";

import { Menu } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Skeleton } from "@/components/ui/misc";
import { CreateItemProvider } from "@/features/work-items/create-item-dialog";
import { TransitionProvider } from "@/features/work-items/transition";
import { cn } from "@/lib/utils";
import { Sidebar } from "./sidebar";
import { TopBar } from "./top-bar";

const COLLAPSE_KEY = "pmt.sidebar.collapsed";

export function AppShell({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    // Restore the user's sidebar preference after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCollapsed(window.localStorage.getItem(COLLAPSE_KEY) === "1");
  }, []);

  useEffect(() => {
    // Close the mobile drawer whenever the route changes.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMobileOpen(false);
  }, [pathname]);

  const toggleCollapsed = () => {
    setCollapsed((c) => {
      window.localStorage.setItem(COLLAPSE_KEY, c ? "0" : "1");
      return !c;
    });
  };

  return (
    <TransitionProvider>
    <CreateItemProvider>
      <div className="flex h-full min-h-0 bg-canvas">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-[60] focus:rounded focus:bg-surface focus:px-3 focus:py-2 focus:shadow-popover"
        >
          Skip to content
        </a>

        {/* Desktop sidebar */}
        <div className={cn("hidden shrink-0 md:block", collapsed ? "w-14" : "w-60")}>
          <Sidebar collapsed={collapsed} onToggle={toggleCollapsed} />
        </div>

        {/* Mobile drawer */}
        {mobileOpen && (
          <div className="fixed inset-0 z-40 md:hidden">
            <div className="absolute inset-0 bg-slate-900/30" onClick={() => setMobileOpen(false)} aria-hidden />
            <div className="absolute inset-y-0 left-0 w-64 animate-fade-in">
              <Sidebar collapsed={false} onToggle={() => setMobileOpen(false)} />
            </div>
          </div>
        )}

        <div className="flex min-w-0 flex-1 flex-col">
          <TopBar
            leading={
              <button
                type="button"
                className="rounded p-1.5 text-slate-600 hover:bg-slate-100 md:hidden"
                onClick={() => setMobileOpen(true)}
                aria-label="Open navigation"
              >
                <Menu className="size-5" />
              </button>
            }
          />
          <main id="main" className="min-h-0 flex-1 overflow-y-auto bg-app">
            {children}
          </main>
        </div>
      </div>
    </CreateItemProvider>
    </TransitionProvider>
  );
}

export function AppShellSkeleton() {
  return (
    <div className="flex h-full">
      <div className="hidden w-60 shrink-0 border-r border-line bg-slate-50 p-3 md:block">
        <Skeleton className="mb-6 h-6 w-28" />
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="mb-2 h-7 w-full" />
        ))}
      </div>
      <div className="flex-1">
        <div className="h-12 border-b border-line" />
        <div className="p-6">
          <Skeleton className="mb-4 h-6 w-48" />
          <Skeleton className="h-64 w-full" />
        </div>
      </div>
    </div>
  );
}
