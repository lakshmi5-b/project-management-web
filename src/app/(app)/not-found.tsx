import { SearchX } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function AppNotFound() {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-20 text-center">
      <SearchX className="mb-3 size-6 text-slate-400" aria-hidden />
      <h1 className="text-base font-semibold text-slate-900">We couldn&apos;t find that page</h1>
      <p className="mt-1 max-w-md text-[13px] text-slate-500">The link may be wrong, or the item may have been moved or deleted.</p>
      <div className="mt-5 flex gap-2">
        <Button asChild>
          <Link href="/projects">Browse projects</Link>
        </Button>
        <Button variant="primary" asChild>
          <Link href="/">Go to For you</Link>
        </Button>
      </div>
    </div>
  );
}
