import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createFakeSupabase } from "@/test/fake-supabase";

const fake = createFakeSupabase();
const rpc = vi.fn();
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => { throw new Error("redirect:" + path); },
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    ...fake.client,
    auth: { getClaims: async () => ({ data: { claims: { sub: "student" } } }) },
    rpc,
  }),
}));
const { getProfile } = await import("./auth");
const { getMyUsage } = await import("./usage");

beforeEach(() => fake.reset());
afterEach(() => { vi.restoreAllMocks(); });

it("routes a missing profile out of the dashboard and handles null usage", async () => {
  const log = vi.spyOn(console, "error");
  fake.respond({ data: null });
  rpc.mockResolvedValueOnce({ data: null, error: null });
  await expect(getProfile()).rejects.toThrow("redirect:/profile-unavailable");
  expect(fake.op(fake.queries[0], "eq")).toEqual(["id", "student"]);
  expect(fake.op(fake.queries[0], "maybeSingle")).toEqual([]);
  expect(await getMyUsage()).toBeNull();
  expect(log).not.toHaveBeenCalled();
});

it("offers recovery on a database error without exposing database details", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  fake.respond({ error: { code: "42501", message: "private" } });
  await expect(getProfile()).rejects.toThrow("redirect:/profile-unavailable");
  expect(warn).toHaveBeenCalledWith("Profile lookup failed", "42501");
});

it("still validates non-null usage data", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  rpc.mockResolvedValueOnce({ data: {}, error: null });
  expect(await getMyUsage()).toBeNull();
  expect(log).toHaveBeenCalledWith("get_my_usage returned an unexpected shape");
});

it("loads an existing profile with its consent and dashboard preferences", async () => {
  fake.respond({ data: { full_name: "Student", consent_version: "2026-12-14", getting_started_dismissed_at: null } });
  expect(await getProfile()).toEqual({
    fullName: "Student", consentVersion: "2026-12-14", gettingStartedDismissedAt: null,
  });
});

const { requireCurrentConsent, routeConsent, consentGateState } = await import("./consent");
const { CURRENT_CONSENT_VERSION } = await import("@jobtechuko/shared");

it.each([null, "2026-12-03"])("blocks consent version %s before loading the app", async (version) => {
  fake.respond({ data: { consent_version: version } });
  expect(await requireCurrentConsent("student")).toMatchObject({ ok: false, reason: "consent_required" });
  fake.respond({ data: { consent_version: version } });
  expect((await consentGateState()).state).toBe("needed");
});

it("allows the current notice", async () => {
  fake.respond({ data: { consent_version: CURRENT_CONSENT_VERSION } });
  expect(await requireCurrentConsent("student")).toBeNull();
});

it("fails closed on a profile error and distinguishes retry from accepting consent", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const failure = { error: { code: "42501", message: "private" } };
  fake.respond(failure);
  expect((await consentGateState()).state).toBe("unavailable");
  fake.respond(failure);
  const response = await routeConsent("student");
  expect(response?.status).toBe(403);
  expect(await response?.json()).toMatchObject({ reason: "consent_required" });
});
