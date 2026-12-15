"use client";

import { AlertTriangle } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";

/** Catches render errors inside the app shell so the sidebar and top bar stay usable. */
export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div role="alert" className="flex flex-col items-center justify-center px-6 py-20 text-center">
      <AlertTriangle className="mb-3 size-6 text-amber-500" aria-hidden />
      <h1 className="text-base font-semibold text-slate-900">This page hit a problem</h1>
      <p className="mt-1 max-w-md text-[13px] text-slate-500">
        Something went wrong while showing this page. Your data is safe. Try again, or go back to your work.
      </p>
      <div className="mt-5 flex gap-2">
        <Button onClick={() => retry()}>Try again</Button>
        <Button variant="primary" asChild>
          <Link href="/">Go to For you</Link>
        </Button>
      </div>
    </div>
  );
}
