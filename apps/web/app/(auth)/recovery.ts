"use server";

import { LoginSchema, SignUpSchema } from "@jobtechuko/shared";
import { createClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";

export type RecoveryState = {
  sent?: boolean;
  done?: boolean;
  expired?: boolean;
  error?: string;
  email?: string;
  fieldErrors?: string[];
};

// One isolated client per request. The email token alone authorizes the reset.
// Never change the account signed in on a shared browser or persist a recovery session.
function recoveryAuth() {
  return createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  }).auth;
}

export async function requestReset(_state: RecoveryState, form: FormData): Promise<RecoveryState> {
  const email = LoginSchema.shape.email.safeParse(form.get("email"));
  if (!email.success) return { fieldErrors: ["Enter a valid email address"] };

  const unavailable = { error: "We couldn't send a link right now. Please try again later.", email: email.data };
  try {
    const { error } = await recoveryAuth().resetPasswordForEmail(email.data, {
      redirectTo: new URL("/reset-password", env.NEXT_PUBLIC_SITE_URL).href,
    });
    // Account-specific errors get the same response as a successful request.
    if (error && (!error.status || error.status >= 500)) return unavailable;
  } catch {
    return unavailable;
  }
  return { sent: true, email: email.data };
}

export async function resetPassword(_state: RecoveryState, form: FormData): Promise<RecoveryState> {
  const token = form.get("token_hash");
  if (typeof token !== "string" || !token || token.length > 512) return { expired: true };
  const password = SignUpSchema.shape.password.safeParse(form.get("password"));
  if (!password.success) return { fieldErrors: password.error.issues.map((issue) => issue.message) };
  if (new TextEncoder().encode(password.data).length > 72) {
    return { fieldErrors: ["Use a shorter password. Some characters take extra space."] };
  }
  if (password.data !== form.get("confirm")) return { error: "Passwords do not match. Try again." };

  const retry = { error: "We couldn't update your password. Request a new link and try a different password." };
  try {
    const auth = recoveryAuth();
    const { data, error } = await auth.verifyOtp({ type: "recovery", token_hash: token });
    if (error || !data.session) return { expired: true };
    try {
      const result = await auth.updateUser({ password: password.data });
      return result.error ? retry : { done: true };
    } finally {
      await auth.signOut({ scope: "local" }).catch(() => undefined);
    }
  } catch {
    return retry;
  }
}
