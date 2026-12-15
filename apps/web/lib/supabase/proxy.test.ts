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
