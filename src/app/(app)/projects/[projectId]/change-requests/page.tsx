import { Suspense } from "react";
import { ChangeRequestsView } from "@/features/governance/change-requests-view";

export default function Page() {
  return (
    <Suspense>
      <ChangeRequestsView />
    </Suspense>
  );
}
