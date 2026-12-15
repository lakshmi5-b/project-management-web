import { Suspense } from "react";
import { SprintReportsView } from "@/features/sprints/sprint-reports-view";

export default function SprintReportsPage() {
  return (
    <Suspense>
      <SprintReportsView />
    </Suspense>
  );
}
