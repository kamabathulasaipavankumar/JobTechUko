import { NextRequest } from "next/server";
import { expect, it, vi } from "vitest";

vi.mock("@/lib/jobs-enabled", () => ({ jobsEnabled: () => true }));
const getClaims = vi.fn();
vi.mock("@supabase/ssr", () => ({ createServerClient: () => ({ auth: { getClaims } }) }));
vi.mock("@/lib/env", () => ({ env: {} }));
const { updateSession } = await import("./proxy");

it.each([true, false])("allows a query-free reset link (signed in: %s)", async (signedIn) => {
  getClaims.mockResolvedValue({ data: signedIn ? { claims: { sub: "student" } } : null });
  // Browsers never include the fragment in the HTTP request.
  const response = await updateSession(new NextRequest("https://example.test/reset-password"));
  expect(response.status).toBe(200);
  expect(response.headers.has("location")).toBe(false);
  expect(response.headers.get("x-middleware-next")).toBe("1");
});

it("keeps a signed-in error landing accessible without opening a redirect loop", async () => {
  getClaims.mockResolvedValue({ data: { claims: { sub: "student" } } });
  const visit = (error: string) => updateSession(new NextRequest("https://example.test/login?auth_error=" + error));
  expect((await visit("cancelled")).headers.has("location")).toBe(false);
  expect((await visit("unknown")).headers.get("location")).toBe("https://example.test/dashboard");
});

it("binds a share once, keeps the original expiry and clears it on account switch", async () => {
  const { SHARE_COOKIE, encodeShare, readShare } = await import("../job-share");
  const expires = Date.now() + 300_000;
  const request = new NextRequest("https://example.test/login?next=%2Fjobs");
  request.cookies.set(SHARE_COOKIE, encodeShare({
    id: crypto.randomUUID(), owner: null, expires, role: "", url: "https://example.org/job",
  }));
  getClaims.mockResolvedValue({ data: { claims: { sub: "student" } } });
  const login = await updateSession(request);
  expect(login.headers.get("location")).toBe("https://example.test/jobs");
  const bound = login.cookies.get(SHARE_COOKIE)!;
  expect(readShare(bound.value)).toMatchObject({ owner: "student", expires });
  request.cookies.set(SHARE_COOKIE, bound.value);
  getClaims.mockResolvedValue({ data: { claims: { sub: "other" } } });
  const switched = await updateSession(request);
  expect(switched.cookies.get(SHARE_COOKIE)?.value).toBe("");
  expect(switched.headers.get("location")).toBe("https://example.test/dashboard");
});
