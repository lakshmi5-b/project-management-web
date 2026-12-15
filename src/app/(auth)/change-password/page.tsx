import type { Metadata } from "next";
import Image from "next/image";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ChangePasswordForm } from "@/features/auth/change-password-form";
import { getSessionUser } from "@/server/session";

export const metadata: Metadata = { title: "Change password" };

/**
 * Choose a new password. Forced after an administrator creates the account or resets its
 * password (the proxy sends people here); otherwise reached from the user menu.
 */
export default function ChangePasswordPage() {
  return (
    <main className="flex min-h-full flex-col items-center justify-center bg-surface px-6 py-12">
      <div className="w-full max-w-sm">
        <Image src="/brand/aapmor-logo.svg" alt="Aapmor" width={128} height={32} className="mb-8 h-7 w-auto" />
        <Suspense>
          <ChangePasswordContent />
        </Suspense>
      </div>
    </main>
  );
}

async function ChangePasswordContent() {
  const user = await getSessionUser();
  if (!user) redirect("/login?expired=1");
  const forced = user.mustChangePassword === true;
  return (
    <>
      <h1 className="text-[24px] font-semibold leading-8 tracking-[-0.01em] text-ink">
        {forced ? "Choose your own password" : "Change password"}
      </h1>
      <p className="mt-1 text-[14px] text-slate-600">
        {forced
          ? `Hi ${user.fullName.split(" ")[0]}. Your administrator set a temporary password; pick a new one to continue.`
          : "Enter your current password, then the new one twice."}
      </p>
      <ChangePasswordForm forced={forced} />
    </>
  );
}
