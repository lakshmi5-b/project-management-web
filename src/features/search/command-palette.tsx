"use client";

import { Command } from "cmdk";
import { Dialog as D } from "radix-ui";
import {
  AlertOctagon,
  FileText,
  FolderKanban,
  Loader2,
  Search,
  ShieldAlert,
  SquareCheck,
  User,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toPlainText } from "@/lib/rich-text";
import { Icons, type AppIcon } from "@/lib/ui/icons";
import { useProjects } from "@/features/projects/api";
import { SEARCH_GROUPS, searchResultHref, useDebouncedValue, useGlobalSearch } from "./api";

const groupIcons: Record<string, AppIcon> = {
  Project: FolderKanban,
  Task: SquareCheck,
  Document: FileText,
  Risk: ShieldAlert,
  Issue: AlertOctagon,
  Employee: User,
};

/** Ctrl+K global search (SRC-01) across projects, tasks, documents, risks, issues and people. */
export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const debounced = useDebouncedValue(query, 250);
  const { data, isFetching, isError } = useGlobalSearch(debounced);
  const { data: projects } = useProjects();

  const go = (href: string) => {
    onOpenChange(false);
    setQuery("");
    router.push(href);
  };

  const showRecent = debounced.trim().length < 2;

  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-slate-900/30 animate-fade-in" />
        <D.Content
          className="fixed left-1/2 top-[12vh] z-50 w-[calc(100vw-2rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-card bg-surface shadow-dialog animate-fade-in"
          aria-describedby={undefined}
        >
          <D.Title className="sr-only">Search</D.Title>
          <Command shouldFilter={false} label="Global search">
            <div className="flex items-center gap-2 border-b border-line px-3">
              <Search className="size-4 text-slate-400" aria-hidden />
              <Command.Input
                value={query}
                onValueChange={setQuery}
                placeholder="Search projects, work items, documents, risks, issues, people"
                className="h-11 flex-1 bg-transparent text-sm outline-none placeholder:text-slate-400"
              />
              {isFetching && <Loader2 className="size-4 animate-spin text-slate-400" aria-label="Searching" />}
            </div>
            <Command.List className="max-h-[60vh] overflow-y-auto p-1.5">
              {showRecent ? (
                <Command.Group
                  heading="Jump to project"
                  className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[12px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-slate-500"
                >
                  {(projects ?? []).slice(0, 8).map((p) => (
                    <Item key={p.id} icon={Icons.folders} title={p.name} summary={p.clientName} onSelect={() => go(`/projects/${p.id}/board`)} />
                  ))}
                  {(projects ?? []).length === 0 && (
                    <p className="px-2 py-6 text-center text-[13px] text-slate-500">Type at least 2 characters to search.</p>
                  )}
                </Command.Group>
              ) : isError ? (
                <p className="px-2 py-6 text-center text-[13px] text-slate-500">Search failed. Try again.</p>
              ) : (
                <>
                  {data && data.length === 0 && !isFetching && (
                    <Command.Empty className="px-2 py-6 text-center text-[13px] text-slate-500">
                      No results for “{debounced}”.
                    </Command.Empty>
                  )}
                  {SEARCH_GROUPS.map((g) => {
                    const hits = (data ?? []).filter((r) => r.entityType === g.type);
                    if (hits.length === 0) return null;
                    return (
                      <Command.Group
                        key={g.type}
                        heading={g.label}
                        className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[12px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-slate-500"
                      >
                        {hits.slice(0, 6).map((r) => (
                          <Item
                            key={`${r.entityType}-${r.entityId}`}
                            icon={groupIcons[r.entityType] ?? Search}
                            title={r.title}
                            summary={toPlainText(r.summary)}
                            onSelect={() => go(searchResultHref(r))}
                          />
                        ))}
                      </Command.Group>
                    );
                  })}
                  {data && data.length > 0 && (
                    <Command.Item
                      value="__all"
                      onSelect={() => go(`/search?q=${encodeURIComponent(debounced)}`)}
                      className="mt-1 flex cursor-default items-center justify-center rounded px-2 py-2 text-[13px] text-brand-blue data-[selected=true]:bg-slate-100"
                    >
                      See all {data.length} results
                    </Command.Item>
                  )}
                </>
              )}
            </Command.List>
          </Command>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

function Item({
  icon: Icon,
  title,
  summary,
  onSelect,
}: {
  icon: AppIcon;
  title: string;
  summary: string | null;
  onSelect: () => void;
}) {
  return (
    <Command.Item
      value={`${title}-${summary ?? ""}`}
      onSelect={onSelect}
      className="flex cursor-default items-center gap-2.5 rounded px-2 py-1.5 text-[13px] data-[selected=true]:bg-slate-100"
    >
      <Icon className="size-4 shrink-0 text-slate-500" aria-hidden />
      <span className="truncate text-slate-900">{title}</span>
      {summary && <span className="ml-auto max-w-[45%] truncate text-xs text-slate-500">{summary}</span>}
    </Command.Item>
  );
}
