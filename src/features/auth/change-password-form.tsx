"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form-controls";
import { changePassword, type ChangePasswordState } from "./actions";
import { signOut } from "./sign-out";

export function ChangePasswordForm({ forced }: Readonly<{ forced: boolean }>) {
  const params = useSearchParams();
  const [state, action, pending] = useActionState<ChangePasswordState, FormData>(changePassword, {});
  const fe = state.fieldErrors;

  return (
    <form action={action} className="mt-6 flex flex-col gap-4" noValidate>
      {state.error && (
        <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-800">
          {state.error}
        </p>
      )}
      <input type="hidden" name="next" value={params.get("next") ?? "/"} />

      <Field label={forced ? "Temporary password" : "Current password"} htmlFor="currentPassword" error={fe?.currentPassword}>
        <Input id="currentPassword" name="currentPassword" type="password" autoComplete="current-password" autoFocus
          aria-invalid={!!fe?.currentPassword || undefined} className="h-9" />
      </Field>
      <Field label="New password" htmlFor="newPassword" error={fe?.newPassword} hint="At least 8 characters.">
        <Input id="newPassword" name="newPassword" type="password" autoComplete="new-password"
          aria-invalid={!!fe?.newPassword || undefined} className="h-9" />
      </Field>
      <Field label="Confirm new password" htmlFor="confirmPassword" error={fe?.confirmPassword}>
        <Input id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password"
          aria-invalid={!!fe?.confirmPassword || undefined} className="h-9" />
      </Field>

      <Button type="submit" variant="primary" size="lg" loading={pending} className="mt-1 w-full">
        Save password
      </Button>
      {forced ? (
        <button type="button" onClick={signOut} className="text-[13px] text-slate-600 underline-offset-2 hover:underline">
          Sign out instead
        </button>
      ) : (
        <Link href="/" className="text-center text-[13px] text-slate-600 underline-offset-2 hover:underline">
          Cancel
        </Link>
      )}
    </form>
  );
}
