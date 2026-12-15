import { redirect } from "next/navigation";
import { Suspense } from "react";

/** `/projects/{id}` has no screen of its own; send people to the project summary. */
export default function ProjectPage({ params }: PageProps<"/projects/[projectId]">) {
  return (
    <Suspense>
      <RedirectToSummary params={params} />
    </Suspense>
  );
}

async function RedirectToSummary({ params }: Pick<PageProps<"/projects/[projectId]">, "params">) {
  const { projectId } = await params;
  return redirect(`/projects/${encodeURIComponent(projectId)}/summary`);
}
