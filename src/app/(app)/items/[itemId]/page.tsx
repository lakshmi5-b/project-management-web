"use client";

import { useParams, useRouter } from "next/navigation";
import { WorkItemDetail } from "@/features/work-items/detail/work-item-detail";

export default function WorkItemPage() {
  const { itemId } = useParams<{ itemId: string }>();
  const router = useRouter();
  return (
    <div className="mx-auto h-full max-w-6xl">
      <WorkItemDetail itemId={itemId} mode="page" onOpen={(id) => router.push(`/items/${id}`)} />
    </div>
  );
}
