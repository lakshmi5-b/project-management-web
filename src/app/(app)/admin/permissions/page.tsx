import { Suspense } from "react";
import { PermissionsAdminView } from "@/features/admin/admin-views";

export default function Page() {
  return (
    <Suspense>
      <PermissionsAdminView />
    </Suspense>
  );
}
