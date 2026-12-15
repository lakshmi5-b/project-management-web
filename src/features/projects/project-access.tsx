"use client";

import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { toast } from "sonner";
import { EmptyState } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api/client";
import { qk } from "@/lib/query-keys";
import { Icons } from "@/lib/ui/icons";
import { useProject } from "./api";

/** True when the API refused a project: 403 (not a member) or 404 (deleted, or hidden from this user). */
export function isNoProjectAccess(err: unknown) {
  return err instanceof ApiError && (err.status === 403 || err.status === 404);
}

/**
 * Wraps every project screen. People only see projects they are assigned to (Administrator and HR see
 * all). When the project is refused, nothing from it stays on screen: its cached data is dropped, a toast
 * explains why and the user is sent back to the project list.
 */
export function ProjectAccessGuard({ children }: { children: ReactNode }) {
  const { projectId } = useParams<{ projectId: string }>();
  const { error } = useProject(projectId);
  const qc = useQueryClient();
  const router = useRouter();
  const denied = isNoProjectAccess(error);

  useEffect(() => {
    if (!denied) return;
    // Drop the project's screens' data (["project", id, …]) but keep the refusal itself cached.
    qc.removeQueries({ queryKey: qk.project(projectId), predicate: (q) => q.queryKey.length > 2 });
    qc.invalidateQueries({ queryKey: qk.projectsAll() });
    toast.error("You don't have access to that project.", { id: "project-access" });
    router.replace("/projects");
  }, [denied, projectId, qc, router]);

  if (!denied) return children;
  return (
    <EmptyState
      icon={Icons.lock}
      className="mt-16"
      title="No access to this project"
      description="It may have been deleted, or you haven't been added to it. Ask the project manager to add you."
      action={
        <Button asChild>
          <Link href="/projects">Back to projects</Link>
        </Button>
      }
    />
  );
}
