import { Suspense } from "react";
import { IntegrationsAdminView } from "@/features/admin/admin-views";

export default function Page() {
  return (
    <Suspense>
      <IntegrationsAdminView />
    </Suspense>
  );
}
