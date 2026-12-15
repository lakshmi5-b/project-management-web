"use client";

import { Bookmark, Check, ChevronDown, Link2, Pencil, Plus, Trash2 } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form-controls";
import {
  Dialog,
  DialogContent,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/overlays";
import { useSession } from "@/features/auth/session-context";
import { cn } from "@/lib/utils";
import {
  PAGE_LABEL,
  useSavedViewActions,
  useSavedViews,
  viewHref,
  viewPageOf,
  viewQuery,
  type SavedView,
} from "./saved-views";

/**
 * "Views" button in the filter bar of a project's board, backlog or All work. Lists the views saved
 * for this page, saves the current filters as a new one, copies a link, and manages names.
 * Renders nothing on pages that don't support views.
 */
export function ViewsMenu() {
  const pathname = usePathname();
  const params = useSearchParams();
  const router = useRouter();
  const { id: userId } = useSession();
  const all = useSavedViews(userId);
  const { save, rename, remove, restore } = useSavedViewActions();
  const [dialog, setDialog] = useState<"save" | "manage" | null>(null);
  // Open dialogs only once the menu has fully closed. Opening during the menu's own close lets the
  // closing menu dismiss the dialog and steal its focus.
  const pendingDialog = useRef<"save" | "manage" | null>(null);
  const openDialog = (d: "save" | "manage") => {
    pendingDialog.current = d;
  };
  const where = viewPageOf(pathname);
  if (!where) return null;

  const query = viewQuery(params);
  const views = all.filter((v) => v.projectId === where.projectId && v.page === where.page);
  const active = views.find((v) => v.query === query);

  const copyLink = async () => {
    await navigator.clipboard.writeText(`${window.location.origin}${viewHref({ ...where, query })}`);
    toast.success("Link copied", { description: "Anyone with access to this project sees the same filters." });
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className={cn(
              "flex h-8 items-center gap-1.5 rounded-control border px-2.5 text-[13px]",
              active ? "border-brand-blue bg-brand-50 text-brand-700" : "border-slate-300 bg-surface text-slate-700 hover:border-slate-400",
            )}
          >
            <Bookmark className={cn("size-4", active ? "fill-brand-blue/20 text-brand-blue" : "text-slate-500")} aria-hidden />
            <span className="max-w-40 truncate">{active ? active.name : "Views"}</span>
            <ChevronDown className="size-3.5 opacity-60" aria-hidden />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          className="w-64"
          onCloseAutoFocus={(e) => {
            const next = pendingDialog.current;
            if (next) {
              e.preventDefault();
              pendingDialog.current = null;
              setDialog(next);
            }
          }}
        >
          <DropdownMenuLabel>Saved views on {PAGE_LABEL[where.page].toLowerCase()}</DropdownMenuLabel>
          {views.length === 0 ? (
            <p className="px-2 pb-2 text-[13px] text-slate-500">None yet. Filter the page, then save it here.</p>
          ) : (
            views.map((v) => (
              <DropdownMenuItem key={v.id} onSelect={() => router.push(viewHref(v))}>
                <Check className={cn("text-brand-blue", v.id === active?.id ? "opacity-100" : "opacity-0")} aria-hidden />
                <span className="truncate">{v.name}</span>
              </DropdownMenuItem>
            ))
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem disabled={!query || !!active} onSelect={() => openDialog("save")}>
            <Plus /> Save current filters
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => void copyLink()}>
            <Link2 /> Copy link to these filters
          </DropdownMenuItem>
          {views.length > 0 && (
            <DropdownMenuItem onSelect={() => openDialog("manage")}>
              <Pencil /> Rename or delete views
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      {dialog === "save" && (
        <SaveViewDialog
          page={PAGE_LABEL[where.page]}
          taken={views.map((v) => v.name.toLowerCase())}
          onClose={() => setDialog(null)}
          onSave={(name) => {
            save({ userId, projectId: where.projectId, page: where.page, name, query });
            toast.success(`Saved "${name}"`, { description: "It's in the Views menu and the project sidebar." });
            setDialog(null);
          }}
        />
      )}
      {dialog === "manage" && (
        <ManageViewsDialog
          views={views}
          onClose={() => setDialog(null)}
          onRename={rename}
          onDelete={(v) => {
            remove(v.id);
            toast(`Deleted "${v.name}"`, { action: { label: "Undo", onClick: () => restore(v) } });
          }}
        />
      )}
    </>
  );
}

function SaveViewDialog({
  page,
  taken,
  onClose,
  onSave,
}: {
  page: string;
  taken: string[];
  onClose: () => void;
  onSave: (name: string) => void;
}) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const submit = () => {
    const n = name.trim();
    if (!n) return setError("Give the view a name");
    if (n.length > 60) return setError("Keep it under 60 characters");
    if (taken.includes(n.toLowerCase())) return setError("There's already a view with this name");
    onSave(n);
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        size="sm"
        title="Save view"
        description={`Saves the current filters on this ${page.toLowerCase()}. Saved views are kept in this browser.`}
        footer={
          <>
            <Button onClick={onClose}>Cancel</Button>
            <Button variant="primary" type="submit" form="save-view-form">
              Save view
            </Button>
          </>
        }
      >
        <form
          id="save-view-form"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <Field label="Name" htmlFor="view-name" required error={error ?? undefined}>
            <Input
              id="view-name"
              autoFocus
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError(null);
              }}
              placeholder="e.g. My open bugs"
              aria-invalid={error ? true : undefined}
            />
          </Field>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ManageViewsDialog({
  views,
  onClose,
  onRename,
  onDelete,
}: {
  views: SavedView[];
  onClose: () => void;
  onRename: (id: string, name: string) => void;
  onDelete: (v: SavedView) => void;
}) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="sm" title="Rename or delete views" footer={<Button onClick={onClose}>Done</Button>}>
        {views.length === 0 ? (
          <p className="text-[13px] text-slate-500">No saved views left on this page.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {views.map((v) => (
              <li key={v.id} className="flex items-center gap-2">
                <Input
                  defaultValue={v.name}
                  aria-label={`Name of ${v.name}`}
                  maxLength={60}
                  onBlur={(e) => {
                    const n = e.target.value.trim();
                    if (n && n !== v.name) {
                      onRename(v.id, n);
                      toast.success(`Renamed to "${n}"`);
                    } else e.target.value = v.name;
                  }}
                />
                <Button size="icon-sm" variant="ghost" aria-label={`Delete ${v.name}`} onClick={() => onDelete(v)}>
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
