import { Suspense } from "react";
import { LeaveView } from "@/features/leave/leave-view";

export default function Page() {
  return (
    <Suspense>
      <LeaveView />
    </Suspense>
  );
}
