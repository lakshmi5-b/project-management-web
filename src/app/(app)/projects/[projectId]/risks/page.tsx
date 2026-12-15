import { Suspense } from "react";
import { RisksView } from "@/features/governance/risks-view";

export default function Page() {
  return (
    <Suspense>
      <RisksView />
    </Suspense>
  );
}
