import { CURRENT_CONSENT_VERSION, needsConsent } from "@jobtechuko/shared";
import { expect, it, vi } from "vitest";

const refresh = vi.fn();
const rpc = vi.fn();
vi.mock("next/cache", () => ({ refresh }));
vi.mock("@/lib/auth", () => ({ getCurrentUser: async () => ({ id: "student" }) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ rpc }) }));
const { acceptConsent } = await import("./consent-actions");

it("saves the current version once and suppresses the prompt on later reads", async () => {
  let saved = "2026-12-03";
  rpc.mockImplementationOnce(async (_name, { p_version }) => {
    saved = p_version;
    return { error: null };
  });
  expect(needsConsent(saved)).toBe(true);
  await expect(acceptConsent()).resolves.toEqual({ ok: true });
  expect(rpc).toHaveBeenCalledExactlyOnceWith("record_consent", { p_version: CURRENT_CONSENT_VERSION });
  expect(refresh).toHaveBeenCalledOnce();
  expect(needsConsent(saved)).toBe(false);
  expect(needsConsent("2099-01-01")).toBe(false);
});

it("leaves a failed save for manual retry without refreshing", async () => {
  vi.clearAllMocks();
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    rpc.mockResolvedValueOnce({ error: { code: "unavailable" } });
    await expect(acceptConsent()).resolves.toMatchObject({ ok: false });
    expect(rpc).toHaveBeenCalledOnce();
    expect(refresh).not.toHaveBeenCalled();
  } finally {
    log.mockRestore();
  }
});
