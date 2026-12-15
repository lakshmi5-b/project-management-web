import { Suspense } from "react";
import { DashboardsView } from "@/features/workspace/global-views";

export default function Page() {
  return (
    <Suspense>
      <DashboardsView />
    </Suspense>
  );
}
