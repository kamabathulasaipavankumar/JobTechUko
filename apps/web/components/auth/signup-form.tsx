"use client";

import { MailCheckIcon } from "lucide-react";
import type { LandingChoice } from "@jobtechuko/shared";
import { useActionState } from "react";
import { signUp, type AuthFormState } from "@/app/(auth)/actions";
import { Field } from "@/components/forms/field";
import { ConsentCheckbox } from "@/components/auth/consent-checkbox";
import { PasswordField } from "@/components/auth/password-field";
import { Button } from "@/components/ui/button";

export function SignUpForm({ choice = null }: { choice?: LandingChoice | null }) {
  const [state, action, pending] = useActionState<AuthFormState, FormData>(signUp, {});

  if (state.message) {
    return (
      <div role="status" className="flex flex-col items-center gap-3 py-2 text-center">
        <span className="inline-flex size-12 items-center justify-center rounded-full bg-accent text-success">
          <MailCheckIcon className="size-6" aria-hidden />
        </span>
        <p className="font-heading text-lg font-semibold text-foreground">Check your inbox</p>
        <p className="text-sm text-muted-foreground">{state.message}</p>
      </div>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      {/* Landing-page choice only (never resume content); validated again on the server. */}
      {choice ? <input type="hidden" name="intent" value={choice.intent} /> : null}
      {choice?.source ? <input type="hidden" name="source" value={choice.source} /> : null}
      <Field
        name="fullName"
        label="Full name"
        autoComplete="name"
        required
        defaultValue={state.values?.fullName}
        errors={state.fieldErrors?.fullName}
      />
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
        autoComplete="new-password"
        required
        hint="At least 8 characters."
        minLength={8}
        errors={state.fieldErrors?.password}
      />
      <ConsentCheckbox errors={state.fieldErrors?.consent} defaultChecked={state.values?.consent} />
      {state.error ? (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      ) : null}
      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? "Creating account…" : "Create account"}
      </Button>
    </form>
  );
}
