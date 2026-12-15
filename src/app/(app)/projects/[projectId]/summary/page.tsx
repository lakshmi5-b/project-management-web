import { Suspense } from "react";
import { SummaryView } from "@/features/projects/summary-view";

export default function SummaryPage() {
  return (
    <Suspense>
      <SummaryView />
    </Suspense>
  );
}
