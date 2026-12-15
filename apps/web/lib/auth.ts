import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type CurrentUser = { id: string; email: string | null };

/**
 * Verifies the session (JWT signature checked by getClaims) and returns a
 * narrow user, or redirects to /login. Call this in every protected page,
 * Server Action and Route Handler: proxy.ts is only an optimistic check.
 */
export async function getCurrentUser(): Promise<CurrentUser> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims?.sub) redirect("/login");
  return { id: claims.sub, email: typeof claims.email === "string" ? claims.email : null };
}

/**
 * For Route Handlers that answer JSON (e.g. POST /api/import, which the mobile
 * app will call too): the same verified check as getCurrentUser(), but returns
 * null instead of redirecting, so the handler can answer 401.
 */
export async function getApiUser(): Promise<CurrentUser | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims?.sub) return null;
  return { id: claims.sub, email: typeof claims.email === "string" ? claims.email : null };
}

export type Profile = {
  fullName: string | null;
  consentVersion: string | null;
  /** When the dashboard's "Getting started" strip was hidden, or null. */
  gettingStartedDismissedAt: string | null;
};

/** Plan usage and top-up credits come from getMyUsage() (lib/usage.ts). */
export const getProfile = cache(async (): Promise<Profile> => {
  const user = await getCurrentUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("full_name, consent_version, getting_started_dismissed_at")
    .eq("id", user.id)
    .maybeSingle();
  // The profile has a unique id. A signed JWT can outlive the account it refers to.
  // Redirect outside the signed-in layout so its header cannot repeat this lookup.
  if (error) {
    console.warn("Profile lookup failed", error.code);
    redirect("/profile-unavailable");
  }
  if (!data) redirect("/profile-unavailable");
  return {
    fullName: data.full_name,
    consentVersion: data.consent_version,
    gettingStartedDismissedAt: data.getting_started_dismissed_at,
  };
});
