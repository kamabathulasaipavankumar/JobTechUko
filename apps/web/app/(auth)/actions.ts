"use server";

import {
  CURRENT_CONSENT_VERSION,
  LoginSchema,
  SignUpSchema,
  landingChoiceQuery,
  parseLandingChoice,
} from "@jobtechuko/shared";
import { cookies } from "next/headers";
import { SHARE_COOKIE } from "@/lib/job-share";
import { redirect } from "next/navigation";
import { z } from "zod";
import { env } from "@/lib/env";
import { safeNextPath } from "@/lib/redirect";
import { createClient } from "@/lib/supabase/server";

export type AuthFormState = {
  error?: string;
  fieldErrors?: Partial<Record<string, string[]>>;
  message?: string;
  values?: { fullName?: string; email?: string; consent?: boolean };
};

export async function signUp(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const raw = {
    fullName: String(formData.get("fullName") ?? ""),
    email: String(formData.get("email") ?? ""),
    password: String(formData.get("password") ?? ""),
    // Native checkbox: present ("on") only when ticked.
    consent: formData.get("consent") === "on",
  };
  const values = { fullName: raw.fullName, email: raw.email, consent: raw.consent };
  const parsed = SignUpSchema.safeParse(raw);
  if (!parsed.success) {
    return { fieldErrors: z.flattenError(parsed.error).fieldErrors, values };
  }

  const { fullName, email, password } = parsed.data;
  // Landing-page choice (intent/source only, validated) survives email confirmation.
  const choiceQuery = landingChoiceQuery(
    parseLandingChoice({
      intent: formData.get("intent")?.toString(),
      source: formData.get("source")?.toString(),
    }),
  );
  const dashboardPath = choiceQuery ? `/dashboard?${choiceQuery}` : "/dashboard";
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      // Read by the handle_new_user trigger into profiles.full_name and
      // profiles.consent_version/consented_at (DPDP consent given on this form).
      data: { full_name: fullName, consent_version: CURRENT_CONSENT_VERSION },
      emailRedirectTo: `${env.NEXT_PUBLIC_SITE_URL}/auth/callback?next=${encodeURIComponent(dashboardPath)}`,
    },
  });

  if (error) {
    // S5: never echo raw auth errors (they can reveal whether an email is registered).
    console.error("signUp failed", error.code, error.status);
    return { error: signUpErrorMessage(error.code), values };
  }

  // Email confirmation on: no session until the link is clicked.
  if (!data.session) {
    return { message: `Check ${email} for a confirmation link to finish signing up.` };
  }
  redirect(dashboardPath);
}

export async function login(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const raw = {
    email: String(formData.get("email") ?? ""),
    password: String(formData.get("password") ?? ""),
  };
  const values = { email: raw.email };
  const parsed = LoginSchema.safeParse(raw);
  if (!parsed.success) {
    return { fieldErrors: z.flattenError(parsed.error).fieldErrors, values };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    if (error.code === "email_not_confirmed") {
      return { error: "Please confirm your email first. Check your inbox for the link.", values };
    }
    return { error: "Invalid email or password.", values };
  }

  redirect(safeNextPath(String(formData.get("next") ?? "")));
}

export async function logout() {
  const supabase = await createClient();
  (await cookies()).delete(SHARE_COOKIE);
  await supabase.auth.signOut();
  redirect("/login");
}

/** User-facing sign-up errors that don't reveal whether an account exists (security review S5). */
function signUpErrorMessage(code: string | undefined): string {
  switch (code) {
    case "weak_password":
      return "That password is too weak. Use at least 8 characters with a mix of letters and numbers.";
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return "Too many attempts. Please wait a few minutes and try again.";
    case "email_address_invalid":
      return "Please use a valid email address.";
    default:
      return "We couldn't create your account. If you already have one, try logging in.";
  }
}
