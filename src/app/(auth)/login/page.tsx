import type { Metadata } from "next";
import Image from "next/image";
import { Suspense } from "react";
import { LoginForm } from "@/features/auth/login-form";

export const metadata: Metadata = { title: "Sign in" };

/**
 * Sign-in is the one place the brand gets room: a navy panel carrying the Aapmor mark and its orbit,
 * next to a plain form. On small screens the panel collapses to a navy band with the logo.
 */
export default function LoginPage() {
  return (
    <main className="grid min-h-full bg-surface lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <section className="relative flex flex-col gap-16 overflow-hidden bg-ink px-8 py-8 text-white lg:px-14 lg:py-12">
        <Image
          src="/brand/aapmor-logo-on-dark.svg"
          alt="Aapmor"
          width={168}
          height={42}
          priority
          className="relative z-10 h-9 w-auto self-start"
        />

        <div className="relative z-10 mt-[18vh] hidden max-w-md lg:block">
          <p className="text-[29px] font-semibold leading-9 tracking-[-0.02em]">
            Every project, sprint and release at Aapmor, in one place.
          </p>
          <p className="mt-4 text-[15px] leading-6 text-slate-300">
            See what is moving, what is stuck and who owns it.
          </p>
        </div>

        {/* The orbit from the logo, rising from the bottom edge: periwinkle tail, Aapmor blue head. */}
        <svg
          viewBox="0 0 600 600"
          className="pointer-events-none absolute -bottom-[380px] left-1/2 hidden h-[640px] w-[640px] -translate-x-1/2 lg:block"
          aria-hidden
        >
          <defs>
            <linearGradient id="login-orbit" gradientUnits="userSpaceOnUse" x1="550" y1="300" x2="58" y2="235">
              <stop offset="0%" stopColor="#7897ff" stopOpacity="0.1" />
              <stop offset="55%" stopColor="#7897ff" stopOpacity="0.6" />
              <stop offset="100%" stopColor="#4d55ff" />
            </linearGradient>
          </defs>
          <circle cx="300" cy="300" r="250" fill="none" stroke="rgb(255 255 255 / 0.07)" strokeWidth="2" />
          <circle
            cx="300"
            cy="300"
            r="250"
            fill="none"
            stroke="url(#login-orbit)"
            strokeWidth="30"
            strokeLinecap="round"
            strokeDasharray="851 1571"
            transform="rotate(135 300 300)"
          />
        </svg>
      </section>

      <section className="flex flex-col items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm">
          <h1 className="text-[24px] font-semibold leading-8 tracking-[-0.01em] text-ink">Sign in</h1>
          <p className="mt-1 text-[14px] text-slate-600">Use your Aapmor username and password.</p>
          <Suspense>
            <LoginForm />
          </Suspense>
          <p className="mt-8 text-[13px] text-slate-500">No account? Ask your administrator to add you.</p>
        </div>
      </section>
    </main>
  );
}
