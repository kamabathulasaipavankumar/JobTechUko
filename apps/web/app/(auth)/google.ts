"use server";

import { cookies, headers } from "next/headers";
import { authDestination } from "@/lib/auth-destination";
import { env } from "@/lib/env";
import { googleEnabled, GOOGLE_ATTEMPT, GOOGLE_DESTINATION } from "@/lib/google-auth";
import { googleError, type GoogleError } from "@/lib/google-errors";
import { createClient } from "@/lib/supabase/server";

export async function startGoogle(next: string, screen: "login" | "signup"): Promise<{ url: string } | { error: GoogleError }> {
  const request = await headers();
  const site = new URL(env.NEXT_PUBLIC_SITE_URL);
  if (!googleEnabled(request.get("host")) || request.get("origin") !== site.origin) {
    return { error: "unavailable" };
  }
  const jar = await cookies();
  jar.delete(GOOGLE_ATTEMPT);
  jar.delete(GOOGLE_DESTINATION);
  try {
    const client = await createClient();
    const { data, error } = await client.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: new URL("/auth/callback", site).href,
        queryParams: { prompt: "select_account" },
      },
    });
    if (error) return { error: googleError(error.code, error.status) };
    if (!data.url || new URL(data.url).origin !== new URL(env.NEXT_PUBLIC_SUPABASE_URL).origin) {
      return { error: "unavailable" };
    }
    const options = {
      path: "/", httpOnly: true, sameSite: "lax" as const, maxAge: 600,
      secure: site.protocol === "https:" || process.env.VERCEL_ENV === "production",
    };
    jar.set(GOOGLE_DESTINATION, authDestination({ next }), options);
    jar.set(GOOGLE_ATTEMPT, screen === "signup" ? "signup" : "login", options);
    return { url: data.url };
  } catch {
    jar.delete(GOOGLE_ATTEMPT);
    jar.delete(GOOGLE_DESTINATION);
    return { error: "network" };
  }
}
