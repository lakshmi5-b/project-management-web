import { Suspense } from "react";
import { ProjectApprovalsView } from "@/features/approvals/approvals-view";

export default function Page() {
  return (
    <Suspense>
      <ProjectApprovalsView />
    </Suspense>
  );
}
