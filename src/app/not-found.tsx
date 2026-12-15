import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-full flex-col items-center justify-center bg-canvas px-6 text-center">
      <p className="font-medium tabular-nums text-sm text-slate-500">404</p>
      <h1 className="mt-1 text-lg font-semibold text-slate-900">Page not found</h1>
      <Link href="/" className="mt-4 text-[13px] text-brand-blue hover:underline">
        Back to Aapmor PMT
      </Link>
    </main>
  );
}
