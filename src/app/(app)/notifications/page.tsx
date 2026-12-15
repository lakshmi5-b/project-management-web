import { Suspense } from "react";
import { NotificationsView } from "@/features/workspace/global-views";

export default function Page() {
  return (
    <Suspense>
      <NotificationsView />
    </Suspense>
  );
}
