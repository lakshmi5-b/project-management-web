import { Suspense } from "react";
import { DocumentsView } from "@/features/documents/documents-view";

export default function Page() {
  return (
    <Suspense>
      <DocumentsView />
    </Suspense>
  );
}
