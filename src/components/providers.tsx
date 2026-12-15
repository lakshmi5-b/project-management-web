"use client";

import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { Toaster, toast } from "sonner";
import { TooltipProvider } from "@/components/ui/overlays";
import { ApiError, errorMessage } from "@/lib/api/client";

function makeQueryClient() {
  const client: QueryClient = new QueryClient({
    queryCache: new QueryCache({
      // 403 = not a member of the project (or the role may not read this). Say so once; when the
      // query belongs to a project, re-check the project so ProjectAccessGuard can leave the screen.
      onError: (err, query) => {
        if (!(err instanceof ApiError) || err.status !== 403) return;
        toast.error(errorMessage(err), { id: "forbidden" });
        const [scope, projectId] = query.queryKey;
        if (scope === "project" && typeof projectId === "string" && query.queryKey.length > 2) {
          client.invalidateQueries({ queryKey: ["project", projectId], exact: true });
        }
      },
    }),
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: true,
        // Retry network/5xx once; never retry client errors (400/403/404) or expired sessions.
        retry: (count, err) => !(err instanceof ApiError && err.status > 0 && err.status < 500) && count < 1,
      },
    },
    mutationCache: new MutationCache({
      // Mutations show a toast on failure unless they handle the error themselves (meta.silent).
      onError: (err, _vars, _ctx, mutation) => {
        if (mutation.meta?.silent) return;
        if (err instanceof ApiError && err.status === 401) return;
        toast.error(errorMessage(err));
      },
    }),
  });
  return client;
}

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(makeQueryClient);
  return (
    <QueryClientProvider client={client}>
      <TooltipProvider delayDuration={300}>
        {children}
        <Toaster
          position="bottom-left"
          toastOptions={{ className: "text-[13px]" }}
          closeButton
          richColors={false}
        />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

declare module "@tanstack/react-query" {
  interface Register {
    mutationMeta: { silent?: boolean };
  }
}
