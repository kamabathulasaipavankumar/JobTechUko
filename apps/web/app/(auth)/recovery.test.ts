import { afterEach, beforeEach, expect, it, vi } from "vitest";

const queue: Array<() => Promise<void>> = [];
let deadline: string | undefined;
vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ after: (task: () => Promise<void>) => queue.push(task) }));
vi.mock("next/headers", () => ({ cookies: async () => ({
  get: () => ({ value: deadline }),
  set: (_key: string, value: string) => { deadline = value; },
}) }));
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
  queue.length = 0;
  deadline = undefined;
  auth.verifyOtp.mockResolvedValue({ data: { session: {} }, error: null });
  auth.signOut.mockResolvedValue({ error: null });
});

it("validates email before requesting recovery", async () => {
  expect(await requestReset({}, form({ email: "bad" }))).toHaveProperty("fieldErrors");
  expect(auth.resetPasswordForEmail).not.toHaveBeenCalled();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it.each(["sent", "unknown", "limited", "outage", "offline"])("returns the same response before delivery for %s", async (scenario) => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  if (scenario === "offline") auth.resetPasswordForEmail.mockRejectedValue(new Error("internal"));
  else auth.resetPasswordForEmail.mockResolvedValue({
    error: scenario === "sent" ? null : { status: scenario === "unknown" ? 400 : scenario === "limited" ? 429 : 500 },
  });
  const response = await requestReset({}, form());
  expect(response).toEqual({ wait: 60, email: "student@example.test" });
  expect(auth.resetPasswordForEmail).not.toHaveBeenCalled();
  expect(queue).toHaveLength(1);
  await queue[0]();
  expect(auth.resetPasswordForEmail).toHaveBeenCalledWith("student@example.test", {
    redirectTo: "https://example.test/reset-password",
  });
});

it("blocks resend for a full minute even with fresh form state", async () => {
  vi.useFakeTimers();
  await requestReset({}, form());
  vi.advanceTimersByTime(59_999);
  expect((await requestReset({}, form())).wait).toBe(1);
  expect(queue).toHaveLength(1);
  vi.advanceTimersByTime(1);
  expect((await requestReset({}, form())).wait).toBe(60);
  expect(queue).toHaveLength(2);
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
