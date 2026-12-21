import { NextRequest } from "next/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createServerClient } from "@supabase/ssr";

const origin = "https://app.example.test";
const provider = "https://auth.example.test";
const auth = {
  exchangeCodeForSession: vi.fn(),
  verifyOtp: vi.fn(),
  signInWithOAuth: vi.fn(),
};
const createClient = vi.fn();
const headers = new Headers({ origin, host: new URL(origin).host });
const jar = { set: vi.fn(), delete: vi.fn() };
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: async () => headers, cookies: async () => jar }));
vi.mock("@/lib/env", () => ({ env: { NEXT_PUBLIC_SITE_URL: origin, NEXT_PUBLIC_SUPABASE_URL: provider } }));
vi.mock("@/lib/supabase/server", () => ({ createClient }));
const { GET } = await import("./route");
const { startGoogle } = await import("@/app/(auth)/google");
const { GOOGLE_ATTEMPT, GOOGLE_DESTINATION } = await import("@/lib/google-auth");
const next = "/dashboard?intent=optimize&source=upload";
const callback = async (search: string, target: string | null = next) => {
  const request = new NextRequest(origin + "/auth/callback" + search, { headers });
  if (target !== null) {
    request.cookies.set(GOOGLE_ATTEMPT, "login");
    if (target) request.cookies.set(GOOGLE_DESTINATION, target);
  }
  const response = await GET(request);
  expect(response.headers.get("cache-control")).toContain("no-store");
  expect(response.headers.get("referrer-policy")).toBe("no-referrer");
  if (target !== null) {
    for (const name of [GOOGLE_ATTEMPT, GOOGLE_DESTINATION]) {
      expect(response.cookies.get(name)?.expires).toEqual(new Date(0));
    }
  }
  return response.headers.get("location");
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubEnv("GOOGLE_AUTH_ENABLED", "true");
  headers.set("origin", origin);
  createClient.mockResolvedValue({ auth });
  auth.signInWithOAuth.mockResolvedValue({ data: { url: provider + "/auth/v1/authorize" }, error: null });
  auth.exchangeCodeForSession.mockResolvedValue({ data: { session: {} }, error: null });
  auth.verifyOtp.mockResolvedValue({ error: null });
});
afterEach(() => vi.unstubAllEnvs());

it("starts Google with default scopes, an exact callback and bounded private cookies", async () => {
  expect(await startGoogle(next + "&secret=discard", "signup")).toEqual({ url: provider + "/auth/v1/authorize" });
  expect(auth.signInWithOAuth).toHaveBeenCalledExactlyOnceWith({
    provider: "google", options: { redirectTo: origin + "/auth/callback", queryParams: { prompt: "select_account" } },
  });
  const options = { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 600 };
  expect(jar.set).toHaveBeenCalledWith(GOOGLE_ATTEMPT, "signup", options);
  expect(jar.set).toHaveBeenCalledWith(GOOGLE_DESTINATION, next, options);
});

it("the SSR SDK builds a PKCE URL without a network request or extra permissions", async () => {
  const network = vi.fn(() => { throw new Error("unexpected provider request"); });
  const setAll = vi.fn();
  createClient.mockResolvedValueOnce(createServerClient(provider, "test-only", {
    cookies: { getAll: () => [], setAll }, global: { fetch: network },
  }));
  const result = await startGoogle(next, "login");
  if (!("url" in result)) throw new Error("start failed");
  const url = new URL(result.url);
  expect(url.pathname).toBe("/auth/v1/authorize");
  expect(url.searchParams.get("redirect_to")).toBe(origin + "/auth/callback");
  expect(url.searchParams.get("provider")).toBe("google");
  expect(url.searchParams.get("prompt")).toBe("select_account");
  expect(url.searchParams.get("code_challenge")).toBeTruthy();
  expect(url.searchParams.has("scopes")).toBe(false);
  expect(url.searchParams.has("access_type")).toBe(false);
  expect(setAll).toHaveBeenCalled();
  expect(network).not.toHaveBeenCalled();
});

it("refuses foreign starts, disabled starts and disabled callbacks before exchange", async () => {
  headers.set("origin", "https://elsewhere.test");
  expect(await startGoogle(next, "login")).toEqual({ error: "unavailable" });
  headers.set("origin", origin);
  vi.stubEnv("GOOGLE_AUTH_ENABLED", "false");
  expect(await startGoogle(next, "login")).toEqual({ error: "unavailable" });
  expect(await callback("?code=unused")).toContain("auth_error=unavailable");
  expect(createClient).not.toHaveBeenCalled();
});

it("does not expose a provider error on start", async () => {
  auth.signInWithOAuth.mockRejectedValueOnce(new Error("private"));
  expect(await startGoogle(next, "login")).toEqual({ error: "network" });
  expect(jar.set).not.toHaveBeenCalled();
});

it("exchanges once and consumes the validated destination", async () => {
  expect(await callback("?code=once")).toBe(origin + next);
  expect(auth.exchangeCodeForSession).toHaveBeenCalledExactlyOnceWith("once");
  expect(await callback("?code=two", "//evil.test")).toBe(origin + "/dashboard");
  expect(await callback("?code=three", "")).toBe(origin + "/dashboard");
});

it.each([
  ["?error=access_denied&code=unused&error_description=private", "cancelled"],
  ["?error=access_denied&next=/dashboard&code=unused", "cancelled"],
  ["?error=server_error&error_code=provider_disabled", "unavailable"],
  ["?error=server_error", "network"],
  ["?error=unknown", "callback"], ["", "callback"], ["?code=a&code=b", "callback"],
])("handles %s before exchange", async (search, category) => {
  expect(await callback(search)).toBe(origin + "/login?auth_error=" + category + "&next=" + encodeURIComponent(next));
  expect(auth.exchangeCodeForSession).not.toHaveBeenCalled();
});

it("handles reused codes, missing sessions and network exceptions", async () => {
  auth.exchangeCodeForSession.mockResolvedValueOnce({ error: { code: "flow_state_not_found" } })
    .mockResolvedValueOnce({ data: { session: null } }).mockRejectedValueOnce(new Error("private"));
  expect(await callback("?code=reused")).toContain("auth_error=callback");
  expect(await callback("?code=missing-session")).toContain("auth_error=network");
  expect(await callback("?code=failed")).toContain("auth_error=network");
});

it("keeps email PKCE and OTP destinations when a Google cookie is stale, even with the flag off", async () => {
  vi.stubEnv("GOOGLE_AUTH_ENABLED", "false");
  expect(await callback("?code=email&next=/resume/import")).toBe(origin + "/resume/import");
  expect(await callback("?token_hash=email&type=signup&next=//evil.test")).toBe(origin + "/dashboard");
  expect(auth.verifyOtp).toHaveBeenCalledExactlyOnceWith({ token_hash: "email", type: "signup" });
  expect(await callback("?code=legacy", null)).toBe(origin + "/dashboard");
  auth.verifyOtp.mockResolvedValueOnce({ error: {} });
  expect(await callback("?token_hash=bad&type=email", null)).toBe(origin + "/login?error=confirmation_failed");
});
