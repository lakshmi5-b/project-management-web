import { Suspense } from "react";
import { UsersAdminView } from "@/features/admin/admin-views";

export default function Page() {
  return (
    <Suspense>
      <UsersAdminView />
    </Suspense>
  );
}
