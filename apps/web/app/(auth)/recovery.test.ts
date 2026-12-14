import { beforeEach, expect, it, vi } from "vitest";

const auth = {
  resetPasswordForEmail: vi.fn(),
  verifyOtp: vi.fn(),
  updateUser: vi.fn(),
  signOut: vi.fn(),
};
vi.mock("@/lib/env", () => ({ env: { NEXT_PUBLIC_SITE_URL: "https://example.test" } }));
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ auth }) }));
const { requestReset, resetPassword } = await import("./recovery");

function form(fields: Record<string, string> = {}) {
  const data = new FormData();
  for (const [key, value] of Object.entries({
    email: "Student@example.test", token_hash: "synthetic", password: "a-new-password",
    confirm: "a-new-password", ...fields,
  })) data.set(key, value);
  return data;
}

beforeEach(() => {
  vi.resetAllMocks();
  auth.verifyOtp.mockResolvedValue({ data: { session: {} }, error: null });
  auth.signOut.mockResolvedValue({ error: null });
});

it("validates email before requesting recovery", async () => {
  expect(await requestReset({}, form({ email: "bad" }))).toHaveProperty("fieldErrors");
  expect(auth.resetPasswordForEmail).not.toHaveBeenCalled();
});

it("uses the configured reset URL and keeps account existence private on resend", async () => {
  auth.resetPasswordForEmail.mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({ error: { status: 400 } });
  const first = await requestReset({}, form());
  expect(first.sent).toBe(true);
  expect(auth.resetPasswordForEmail).toHaveBeenCalledWith("student@example.test", {
    redirectTo: "https://example.test/reset-password",
  });
  expect(await requestReset(first, form())).toEqual(first);
});

it("handles mail outages without exposing internal errors", async () => {
  auth.resetPasswordForEmail.mockRejectedValue(new Error("internal"));
  const state = await requestReset({}, form());
  expect(state.error).toBeTruthy();
  expect(state.error).not.toContain("internal");
});

it.each<Record<string, string>>([{ password: "short" }, { confirm: "other" }, { token_hash: "" }])("rejects invalid fields before spending the token %o", async (fields) => {
  await resetPassword({}, form(fields));
  expect(auth.verifyOtp).not.toHaveBeenCalled();
  expect(auth.updateUser).not.toHaveBeenCalled();
});

it("rejects an expired or reused link", async () => {
  auth.verifyOtp.mockResolvedValue({ data: {}, error: { code: "otp_expired" } });
  expect(await resetPassword({}, form())).toEqual({ expired: true });
  expect(auth.updateUser).not.toHaveBeenCalled();
});

it.each([true, false])("disposes of the recovery session after update (success %s)", async (ok) => {
  auth.updateUser.mockResolvedValue({ error: ok ? null : { code: "same_password" } });
  const result = await resetPassword({}, form());
  expect(auth.verifyOtp).toHaveBeenCalledWith({ type: "recovery", token_hash: "synthetic" });
  expect(auth.updateUser).toHaveBeenCalledWith({ password: "a-new-password" });
  expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });
  if (ok) expect(result.done).toBe(true);
  else expect(result.error).toContain("Request a new link");
});
