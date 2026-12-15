import { Suspense } from "react";
import { WorkflowsAdminView } from "@/features/admin/admin-views";

export default function Page() {
  return (
    <Suspense>
      <WorkflowsAdminView />
    </Suspense>
  );
}
