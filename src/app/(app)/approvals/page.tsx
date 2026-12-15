import { Suspense } from "react";
import { ApprovalsInboxView } from "@/features/approvals/approvals-view";

export default function Page() {
  return (
    <Suspense>
      <ApprovalsInboxView />
    </Suspense>
  );
}
