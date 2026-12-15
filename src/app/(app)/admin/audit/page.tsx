import { Suspense } from "react";
import { AuditAdminView } from "@/features/admin/admin-views";

export default function Page() {
  return (
    <Suspense>
      <AuditAdminView />
    </Suspense>
  );
}
