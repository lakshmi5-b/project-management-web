import { Suspense } from "react";
import { ResourcesView } from "@/features/resources/resources-view";

export default function Page() {
  return (
    <Suspense>
      <ResourcesView />
    </Suspense>
  );
}
