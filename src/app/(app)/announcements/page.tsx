import { Suspense } from "react";
import { AnnouncementsView } from "@/features/workspace/global-views";

export default function Page() {
  return (
    <Suspense>
      <AnnouncementsView />
    </Suspense>
  );
}
