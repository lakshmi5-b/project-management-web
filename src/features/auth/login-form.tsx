"use client";

import { useSearchParams } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form-controls";
import { login, type LoginState } from "./actions";

export function LoginForm() {
  const params = useSearchParams();
  const [state, action, pending] = useActionState<LoginState, FormData>(login, {});
  const expired = params.get("expired") === "1";
  const server = useServerWarmup();

  return (
    <form action={action} className="mt-6 flex flex-col gap-4" noValidate>
      {expired && !state.error && (
        <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-[13px] text-amber-900">
          Your session expired. Sign in again to continue.
        </p>
      )}
      {state.error && (
        <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-800">
          {state.error}
        </p>
      )}

      {server === "waking" && !state.error && (
        <p role="status" className="flex items-center gap-2 rounded-md border border-line bg-slate-50 px-3 py-2 text-[13px] text-slate-700">
          <span className="size-3 animate-spin rounded-full border-2 border-slate-300 border-t-slate-600" aria-hidden />
          Connecting to the server. The first sign-in of the day can take up to a minute.
        </p>
      )}
      {server === "down" && !state.error && (
        <p role="alert" className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-[13px] text-amber-900">
          The PMT server isn&apos;t answering yet. You can still try to sign in.
        </p>
      )}

      <input type="hidden" name="next" value={params.get("next") ?? "/"} />

      <Field label="Username" htmlFor="userName" error={state.fieldErrors?.userName}>
        <Input
          id="userName"
          name="userName"
          autoComplete="username"
          autoFocus
          defaultValue={state.userName}
          aria-invalid={!!state.fieldErrors?.userName || undefined}
          aria-describedby={state.fieldErrors?.userName ? "userName-error" : undefined}
          className="h-9"
        />
      </Field>
      <Field label="Password" htmlFor="password" error={state.fieldErrors?.password}>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          aria-invalid={!!state.fieldErrors?.password || undefined}
          aria-describedby={state.fieldErrors?.password ? "password-error" : undefined}
          className="h-9"
        />
      </Field>
      <Button type="submit" variant="primary" size="lg" loading={pending} className="mt-1 w-full">
        Sign in
      </Button>
    </form>
  );
}

type ServerState = "checking" | "waking" | "ready" | "down";

/**
 * Pings /api/warmup when the page opens. The hosted API sleeps when idle; waking it now means the
 * actual sign-in is quick. Only shows a note if the server hasn't answered within 2.5 seconds.
 */
function useServerWarmup(): ServerState {
  const [state, setState] = useState<ServerState>("checking");
  useEffect(() => {
    let done = false;
    const slow = setTimeout(() => !done && setState("waking"), 2500);
    fetch("/api/warmup", { cache: "no-store" })
      .then((r) => r.json() as Promise<{ reachable: boolean }>)
      .then((d) => setState(d.reachable ? "ready" : "down"))
      .catch(() => setState("down"))
      .finally(() => {
        done = true;
        clearTimeout(slow);
      });
    return () => {
      done = true;
      clearTimeout(slow);
    };
  }, []);
  return state;
}
