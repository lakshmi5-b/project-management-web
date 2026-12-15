import { Suspense } from "react";
import { MembersView } from "@/features/projects/members-view";

export default function Page() {
  return (
    <Suspense>
      <MembersView />
    </Suspense>
  );
}
