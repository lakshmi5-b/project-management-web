import { Suspense } from "react";
import { IssuesView } from "@/features/governance/issues-view";

export default function Page() {
  return (
    <Suspense>
      <IssuesView />
    </Suspense>
  );
}
