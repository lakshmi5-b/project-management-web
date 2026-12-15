import { Suspense } from "react";
import { ItemsView } from "@/features/work-items/items-view";

export default function ItemsPage() {
  return (
    <Suspense>
      <ItemsView />
    </Suspense>
  );
}
