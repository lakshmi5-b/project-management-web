import { Suspense } from "react";
import { DiscussionsView } from "@/features/collaboration/collaboration-views";

export default function Page() {
  return (
    <Suspense>
      <DiscussionsView />
    </Suspense>
  );
}
