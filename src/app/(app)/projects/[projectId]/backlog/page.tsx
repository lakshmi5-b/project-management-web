import { Suspense } from "react";
import { BacklogView } from "@/features/backlog/backlog-view";

export default function BacklogPage() {
  return (
    <Suspense>
      <BacklogView />
    </Suspense>
  );
}
