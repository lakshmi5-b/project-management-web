import { Suspense } from "react";
import { ProjectDocumentsView } from "@/features/documents/documents-view";

export default function Page() {
  return (
    <Suspense>
      <ProjectDocumentsView />
    </Suspense>
  );
}
