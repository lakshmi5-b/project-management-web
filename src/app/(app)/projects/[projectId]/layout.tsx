import { Suspense } from "react";
import { ProjectAccessGuard } from "@/features/projects/project-access";
import { ItemPanel } from "@/features/work-items/item-panel";

export default function ProjectLayout({ children }: LayoutProps<"/projects/[projectId]">) {
  return (
    <Suspense>
      <ProjectAccessGuard>
        {children}
        <ItemPanel />
      </ProjectAccessGuard>
    </Suspense>
  );
}
