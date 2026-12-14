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
  useEffect(() => {
    // Some email redirects return to the request page. Keep the token in
    // the fragment and forward only recovery data to a fixed local path.
    function resumeRecovery() {
      const hash = new URLSearchParams(window.location.hash.slice(1));
      if (hash.get("error_code") === "otp_expired") {
        window.location.replace("/reset-password#error_code=otp_expired");
      } else if (hash.has("token_hash")) {
        const fragment = new URLSearchParams({ token_hash: hash.get("token_hash") ?? "" });
        window.location.replace(`/reset-password#${fragment}`);
      }
    }
    resumeRecovery();
    window.addEventListener("hashchange", resumeRecovery);
    return () => window.removeEventListener("hashchange", resumeRecovery);
  }, []);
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
  return hydrated ? <RecoveryLink /> : <p role="status">Opening your reset link…</p>;
}

function readRecoveryLink() {
  const fragment = new URLSearchParams(window.location.hash.slice(1));
  const token = fragment.get("token_hash");
  if (fragment.has("error") || fragment.has("error_code") || !token || token.length > 512) return null;
  return token;
}

function RecoveryLink() {
  // A second email opened in the same tab may only change the hash. Remount
  // the form so stale inputs and action results cannot follow the newer link.
  const [token, setToken] = useState(readRecoveryLink);
  useEffect(() => {
    function capture() {
      const fragment = new URLSearchParams(window.location.hash.slice(1));
      if (!fragment.has("token_hash") && !fragment.has("error_code") && !fragment.has("error")) return;
      setToken(readRecoveryLink());
      window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
    }
    capture();
    window.addEventListener("hashchange", capture);
    return () => window.removeEventListener("hashchange", capture);
  }, []);
  return token ? <ResetWithToken key={token} token={token} /> : <ExpiredLink />;
}

function ExpiredLink() {
  return (
    <div>
      <p role="alert">This link has expired, request a new one.</p>
      <Link className={linkClass} href="/forgot-password">Request a new link</Link>
    </div>
  );
}

function ResetWithToken({ token }: { token: string }) {
  const [state, action, pending] = useActionState<RecoveryState, FormData>(resetPassword, {});
  if (state.done) {
    return (
      <div role="status">
        <p>Your password has been updated.</p>
        <Link className={linkClass} href="/login">Log in with your new password</Link>
      </div>
    );
  }
  if (state.expired) return <ExpiredLink />;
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
