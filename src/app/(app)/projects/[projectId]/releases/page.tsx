import { Suspense } from "react";
import { ReleasesView } from "@/features/releases/releases-view";

export default function Page() {
  return (
    <Suspense>
      <ReleasesView />
    </Suspense>
  );
}
