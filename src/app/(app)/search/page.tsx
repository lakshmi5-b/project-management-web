import { Suspense } from "react";
import { SearchView } from "@/features/workspace/global-views";

export default function Page() {
  return (
    <Suspense>
      <SearchView />
    </Suspense>
  );
}
