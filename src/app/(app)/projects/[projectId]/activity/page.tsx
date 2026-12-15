import { Suspense } from "react";
import { ActivityView } from "@/features/collaboration/collaboration-views";

export default function Page() {
  return (
    <Suspense>
      <ActivityView />
    </Suspense>
  );
}
