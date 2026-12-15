import { Suspense } from "react";
import { SettingsView } from "@/features/projects/settings-view";

export default function Page() {
  return (
    <Suspense>
      <SettingsView />
    </Suspense>
  );
}
