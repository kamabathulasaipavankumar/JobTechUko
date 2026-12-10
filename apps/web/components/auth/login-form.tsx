"use client";

import { useActionState } from "react";
import { login, type AuthFormState } from "@/app/(auth)/actions";
import { Field } from "@/components/forms/field";
import { PasswordField } from "@/components/auth/password-field";
import { Button } from "@/components/ui/button";
import { useHydrated } from "@/lib/use-hydrated";

export function LoginForm({ next, initialError }: { next?: string; initialError?: string }) {
  const [state, action, pending] = useActionState<AuthFormState, FormData>(login, {
    error: initialError,
  });

  // Not disabled before hydration: the form posts the Server Action as a plain
  // form submit until React is ready (progressive enhancement). data-hydrated
  // tells tests when the client-side path (pending state, inline errors) is live.
  const hydrated = useHydrated();
  return (
    <form action={action} className="flex flex-col gap-4" noValidate data-hydrated={hydrated}>
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <Field
        name="email"
        label="Email"
        type="email"
        autoComplete="email"
        required
        defaultValue={state.values?.email}
        errors={state.fieldErrors?.email}
      />
      <PasswordField
        name="password"
        label="Password"
        autoComplete="current-password"
        required
        errors={state.fieldErrors?.password}
      />
      {state.error ? (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      ) : null}
      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? "Logging in…" : "Log in"}
      </Button>
    </form>
  );
}
