import { afterEach, expect, it, vi } from "vitest";
import { encodeShare, extractShare, readShare, SHARE_COOKIE, shareOptions } from "@/lib/job-share";
import { POST } from "./route";

const auth = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth", () => ({ getApiUser: auth }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: () => { throw Error("unexpected DB access"); } }));

const url = "https://example.org/jobs/123?ref=test";
const form = (values: Record<string, string>) => new URLSearchParams(values);
const post = (body: URLSearchParams, headers?: HeadersInit) => POST(new Request("https://example.test/jobs/share", {
  method: "POST", body, headers,
}));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  auth.mockReset();
});

it("prefers the explicit URL, otherwise uses the first link in text", () => {
  const text = "Apply here: " + url + " or https://example.com";
  expect(extractShare(form({ url: "http://other.example", text }))?.url).toBe("http://other.example");
  expect(extractShare(form({ text, title: "Graduate Engineer" }))).toEqual({ url, role: "Graduate Engineer" });
});
it.each(["", "javascript:alert(1)", "data:text/plain,x", "https:///jobs", "https://u:p@example.org", "http://localhost", "https://example.org/" + "x".repeat(2048)])("rejects invalid shares %#", bad => {
  expect(extractShare(form({ url: bad, text: "no posting" }))).toBeNull();
});
it.each(["<b>Engineer</b>", "Developer\nMumbai", "https://example.org", "x".repeat(201)])("ignores non-plain or long titles %#", title => {
  expect(extractShare(form({ url, title }))?.role).toBe("");
});
it.each([null, "student"])("prepares a private draft without logging, fetching or writing (%s)", async owner => {
  vi.stubEnv("JOBS_ENABLED", "true");
  auth.mockResolvedValue(owner ? { id: owner } : null);
  const network = vi.fn();
  vi.stubGlobal("fetch", network);
  const logs = (["log", "warn", "error", "info", "debug"] as const).map(method => vi.spyOn(console, method));
  const response = await post(form({ url, title: "Designer" }));
  expect(response.status).toBe(303);
  expect(response.headers.get("location")).toBe(owner ? "/jobs" : "/login?next=%2Fjobs");
  expect(response.headers.get("cache-control")).toBe("no-store");
  const cookie = response.headers.get("set-cookie")!;
  expect(cookie).toMatch(/HttpOnly/i);
  expect(cookie).toMatch(/SameSite=Lax/i);
  expect(cookie).toContain("Max-Age=600");
  expect(cookie.includes("Secure")).toBe(shareOptions.secure);
  const raw = cookie.split(";")[0]!.slice(SHARE_COOKIE.length + 1);
  expect(readShare(raw)).toMatchObject({ owner, role: "Designer", url });
  expect(readShare(encodeShare({ ...readShare(raw)!, expires: Date.now() - 1 }))).toBeNull();
  expect(network).not.toHaveBeenCalled();
  for (const log of logs) expect(log).not.toHaveBeenCalled();
});
it("rejects disabled, malformed and oversized POSTs before authentication, even without Content-Length", async () => {
  vi.stubEnv("JOBS_ENABLED", "false");
  expect((await post(form({ url }))).status).toBe(404);
  vi.stubEnv("JOBS_ENABLED", "true");
  expect((await post(form({ url: "javascript:bad", text: url }))).status).toBe(400);
  expect((await post(form({ url }), { "content-length": "16385" })).status).toBe(413);
  expect((await post(form({ url, text: "x".repeat(16384) }))).status).toBe(413);
  expect(auth).not.toHaveBeenCalled();
});
