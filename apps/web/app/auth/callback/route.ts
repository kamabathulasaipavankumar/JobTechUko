import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { authDestination } from "@/lib/auth-destination";
import { googleEnabled, GOOGLE_ATTEMPT, GOOGLE_DESTINATION } from "@/lib/google-auth";
import { googleError, type GoogleError } from "@/lib/google-errors";
import { safeNextPath } from "@/lib/redirect";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const { searchParams: query, origin } = request.nextUrl;
  const marker = request.cookies.get(GOOGLE_ATTEMPT)?.value;
  const code = query.get("code");
  const tokenHash = query.get("token_hash");
  const type = query.get("type") as EmailOtpType | null;

  function finish(path: string) {
    const response = NextResponse.redirect(new URL(path, origin));
    response.headers.set("Cache-Control", "private, no-store");
    response.headers.set("Referrer-Policy", "no-referrer");
    if (marker || request.cookies.has(GOOGLE_DESTINATION)) {
      response.cookies.delete(GOOGLE_ATTEMPT);
      response.cookies.delete(GOOGLE_DESTINATION);
    }
    return response;
  }

  // Email confirmations carry next, or OTP parameters. A previous Google
  // attempt must never supply their destination or disable email login.
  const failed = query.has("error") || query.has("error_code");
  const email = query.has("next") || query.has("token_hash") || query.has("type");
  if ((failed || !email) && (marker === "login" || marker === "signup")) {
    const next = authDestination({ next: request.cookies.get(GOOGLE_DESTINATION)?.value });
    const fail = (category: GoogleError) => finish(`/login?auth_error=${category}` +
      (next === "/dashboard" ? "" : "&next=" + encodeURIComponent(next)));
    if (!googleEnabled(request.headers.get("host"))) return fail("unavailable");
    if (failed) {
      const reason = query.get("error");
      return fail(googleError(reason === "access_denied" ? reason : query.get("error_code") || reason));
    }
    if (!code || query.getAll("code").length !== 1) return fail("callback");
    try {
      const client = await createClient();
      const { data, error } = await client.auth.exchangeCodeForSession(code);
      if (error) return fail(googleError(error.code, error.status));
      return data.session ? finish(next) : fail("network");
    } catch {
      return fail("network");
    }
  }

  if (failed) return finish("/login?error=confirmation_failed");
  const next = safeNextPath(query.get("next"));
  const supabase = await createClient();
  let ok = false;
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    ok = !error;
  } else if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    ok = !error;
  }
  return finish(ok ? next : "/login?error=confirmation_failed");
}
