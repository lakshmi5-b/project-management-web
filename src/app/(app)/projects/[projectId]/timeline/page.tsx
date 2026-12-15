import type { Metadata } from "next";
import { Suspense } from "react";
import { TimelineView } from "@/features/timeline/timeline-view";

export const metadata: Metadata = { title: "Timeline" };

export default function TimelinePage() {
  return (
    <Suspense>
      <TimelineView />
    </Suspense>
  );
}
