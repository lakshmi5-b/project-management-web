"use client";

import { Dialog as D } from "radix-ui";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback } from "react";
import { keepOpenWhileEditing } from "@/components/ui/overlays";
import { WorkItemDetail } from "./detail/work-item-detail";

/** Opens/closes the work item side panel through the `?item=` query param, so links are shareable. */
export function useItemPanel() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const current = params.get("item");

  const setItem = useCallback(
    (id: string | null) => {
      const next = new URLSearchParams(params.toString());
      if (id) next.set("item", id);
      else next.delete("item");
      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [params, pathname, router],
  );

  return { current, open: setItem, close: () => setItem(null) };
}

export function ItemPanel() {
  const { current, open, close } = useItemPanel();
  return (
    <D.Root open={!!current} onOpenChange={(o) => !o && close()}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-40 bg-slate-900/10" />
        <D.Content
          aria-describedby={undefined}
          onEscapeKeyDown={keepOpenWhileEditing}
          className="fixed inset-y-0 right-0 z-40 flex w-full max-w-[min(920px,100vw)] flex-col border-l border-line bg-surface shadow-dialog animate-slide-in-right focus:outline-none"
        >
          <D.Title className="sr-only">Work item details</D.Title>
          {current && <WorkItemDetail key={current} itemId={current} mode="panel" onClose={close} onOpen={open} />}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
