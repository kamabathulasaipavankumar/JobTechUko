import { landingChoiceQuery, parseLandingChoice } from "@jobtechuko/shared";
import { jobsEnabled } from "@/lib/jobs-enabled";
import { SHARE_COOKIE, readShare, encodeShare, shareOptions } from "@/lib/job-share";
import { googleMessage } from "@/lib/google-errors";
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@jobtechuko/shared";
import { env } from "@/lib/env";

const PROTECTED_PREFIXES = ["/dashboard", "/resume", "/account", "/jobs"];
const AUTH_PAGES = ["/login", "/signup"];

function matchesPrefix(pathname: string, prefixes: string[]) {
  return prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/**
 * Refreshes the Supabase session cookie on every request and does optimistic
 * route protection. Pages must still verify with getCurrentUser() (lib/auth.ts).
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  let cacheHeaders: Record<string, string> = {};

  const supabase = createServerClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
          // No-cache headers so a CDN never serves one user's session to another.
          cacheHeaders = { ...cacheHeaders, ...headers };
          for (const [key, value] of Object.entries(headers)) response.headers.set(key, value);
        },
      },
    },
  );

  // Do not run code between createServerClient and getClaims(): it refreshes the session.
  const { data } = await supabase.auth.getClaims();
  const isSignedIn = Boolean(data?.claims?.sub);
  const { pathname, search } = request.nextUrl;

  // Bind a signed-out share to the first verified account without extending its lifetime.
  const raw = request.cookies.get(SHARE_COOKIE)?.value;
  const draft = raw && jobsEnabled() ? readShare(raw) : null;
  if (raw) {
    const owner = data?.claims?.sub;
    if (!draft || (draft.owner && draft.owner !== owner)) {
      response.cookies.delete(SHARE_COOKIE);
    } else if (!draft.owner && owner) {
      response.cookies.set(SHARE_COOKIE, encodeShare({ ...draft, owner }), {
        ...shareOptions, maxAge: Math.ceil((draft.expires - Date.now()) / 1000),
      });
    }
  }

  const redirectTo = (path: string) => {
    const redirect = NextResponse.redirect(new URL(path, request.url));
    // Carry refreshed auth cookies and cache headers over to the redirect.
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    for (const [key, value] of Object.entries(cacheHeaders)) redirect.headers.set(key, value);
    return redirect;
  };

  if (!isSignedIn && matchesPrefix(pathname, PROTECTED_PREFIXES)) {
    return redirectTo(`/login?next=${encodeURIComponent(pathname + search)}`);
  }

  if (isSignedIn && matchesPrefix(pathname, AUTH_PAGES)) {
    // A failed attempt may leave an existing session intact. Show the fixed
    // message once instead of swallowing it with the usual auth redirect.
    if (pathname === "/login" && googleMessage(request.nextUrl.searchParams.get("auth_error"))) return response;
    // A Lax session cookie can first arrive on the GET following the share POST.
    if (draft && (!draft.owner || draft.owner === data?.claims?.sub) &&
        request.nextUrl.searchParams.get("next") === "/jobs") return redirectTo("/jobs");
    // Keep the landing-page choice (validated whitelist only) for the dashboard banner.
    const query = landingChoiceQuery(parseLandingChoice(request.nextUrl.searchParams));
    return redirectTo(query ? `/dashboard?${query}` : "/dashboard");
  }

  return response;
}
