import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AppShell, AppShellSkeleton } from "@/components/shell/app-shell";
import { Providers } from "@/components/providers";
import { SessionProvider } from "@/features/auth/session-context";
import { getSessionUser } from "@/server/session";

/**
 * Authenticated shell. The session is a request-time read, so with Cache Components it must sit
 * behind <Suspense>; the skeleton is the static shell that paints instantly.
 */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <Suspense fallback={<AppShellSkeleton />}>
      <SessionGate>{children}</SessionGate>
    </Suspense>
  );
}

async function SessionGate({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/api/session/clear");
  return (
    <SessionProvider user={user}>
      <Providers>
        <AppShell>{children}</AppShell>
      </Providers>
    </SessionProvider>
  );
}
