"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { requestReset, resetPassword, type RecoveryState } from "@/app/(auth)/recovery";
import { PasswordField } from "@/components/auth/password-field";
import { Field } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import { useHydrated } from "@/lib/use-hydrated";

const linkClass = "inline-flex min-h-11 items-center text-sm font-medium text-primary underline underline-offset-4";

function ResendButton({ wait, pending }: { wait: number; pending: boolean }) {
  const [seconds, setSeconds] = useState(wait);
  useEffect(() => {
    if (!wait) return;
    const until = Date.now() + wait * 1000;
    const timer = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      setSeconds(left);
      if (!left) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [wait]);
  return (
    <Button type="submit" size="lg" disabled={pending || seconds > 0}>
      {pending ? "Sending…" : seconds ? `Resend in ${seconds}s` : wait ? "Resend reset link" : "Send reset link"}
    </Button>
  );
}

export function RequestResetForm({ initialWait }: { initialWait: number }) {
  const [state, action, pending] = useActionState<RecoveryState, FormData>(requestReset, { wait: initialWait });
  const wait = state.wait ?? 0;
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <Field id="recovery-email" name="email" label="Email" type="email" autoComplete="email" required
        defaultValue={state.email} errors={state.fieldErrors} />
      {wait > 0 && (
        <p role="status" className="text-sm">
          If an account uses this email, check your inbox and spam folder for a reset link.
          If nothing arrives, request a new link when the timer ends.
        </p>
      )}
      {state.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
      <ResendButton key={pending ? "pending" : wait} pending={pending} wait={wait} />
      <Link href="/login" className={linkClass}>Back to login</Link>
    </form>
  );
}

export function ResetForm() {
  const hydrated = useHydrated();
  return hydrated ? <ResetWithToken /> : <p role="status">Opening your reset link…</p>;
}

function ResetWithToken() {
  // The email fragment stays out of request URLs. Consume the token only on submit.
  const [token] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get("token_hash"));
  const [state, action, pending] = useActionState<RecoveryState, FormData>(resetPassword, {});
  useEffect(() => {
    if (token) window.history.replaceState(null, "", window.location.pathname);
  }, [token]);

  if (state.done) {
    return (
      <div role="status">
        <p>Your password has been updated.</p>
        <Link className={linkClass} href="/login">Log in with your new password</Link>
      </div>
    );
  }
  if (!token || state.expired) {
    return (
      <div>
        <p role="alert">This link is missing, expired or already used.</p>
        <Link className={linkClass} href="/forgot-password">Request a new link</Link>
      </div>
    );
  }
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="token_hash" value={token} />
      <PasswordField name="password" label="New password" autoComplete="new-password"
        hint="Use 8 to 72 characters." required errors={state.fieldErrors} />
      <PasswordField name="confirm" label="Confirm password" autoComplete="new-password" required />
      {state.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
      <Button type="submit" disabled={pending} size="lg">{pending ? "Updating…" : "Update password"}</Button>
      <Link className={linkClass} href="/forgot-password">Request a new link</Link>
    </form>
  );
}
