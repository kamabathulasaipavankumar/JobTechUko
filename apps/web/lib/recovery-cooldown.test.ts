import { afterEach, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

it.each([
  ["production", "https://example.test", "https://example.supabase.co", "1", 60],
  ["remote database", "http://localhost:3100", "https://example.supabase.co", "1", 60],
  ["ordinary local build", "http://localhost:3100", "http://127.0.0.1:54321", "", 60],
  ["CI recovery stack", "http://localhost:3100", "http://127.0.0.1:54321", "1", 8],
] as const)("uses the correct resend cooldown for %s", async (_, site, database, flag, seconds) => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("CI", "true");
  vi.stubEnv("VERCEL", undefined);
  vi.stubEnv("CI_LOCAL_RECOVERY", flag);
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", site);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", database);
  const { resetWaitSeconds } = await import("./recovery-cooldown");
  expect(resetWaitSeconds).toBe(seconds);
});

it.each([
  ["Vercel", "true", "1"],
  ["outside CI", undefined, undefined],
] as const)("ignores the override on %s even with local URLs", async (_, ci, vercel) => {
  vi.stubEnv("CI", ci);
  vi.stubEnv("VERCEL", vercel);
  vi.stubEnv("CI_LOCAL_RECOVERY", "1");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "http://localhost:3100");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://localhost:54321");
  const { resetWaitSeconds } = await import("./recovery-cooldown");
  expect(resetWaitSeconds).toBe(60);
});
