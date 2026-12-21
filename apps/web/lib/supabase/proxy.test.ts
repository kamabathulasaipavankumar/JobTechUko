import { NextRequest } from "next/server";
import { expect, it, vi } from "vitest";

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
