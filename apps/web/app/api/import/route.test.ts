import { beforeEach, expect, it, vi } from "vitest";
import { createFakeSupabase } from "@/test/fake-supabase";

const fake = createFakeSupabase();
const runAi = vi.fn(async () => ({ data: {} }));
vi.mock("@jobtechuko/ai", () => ({ resumeImportTask: {} }));
vi.mock("@/lib/ai/run", () => ({ runAi }));
vi.mock("@/lib/import/extract", () => ({}));
vi.mock("@/lib/auth", () => ({ getApiUser: async () => ({ id: "student" }) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => fake.client }));
const { POST } = await import("./route");

beforeEach(() => {
  fake.reset();
  runAi.mockClear();
});

it.each([1, 49, 50, 51])("checks %i base resumes before metered import", async (count) => {
  fake.respond({ count });
  const response = await POST(new Request("https://example.org/api/import", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: "Education and experience building student projects. ".repeat(15) }),
  }));
  expect(fake.queries[0].table).toBe("resumes");
  expect(fake.op(fake.queries[0], "eq")).toEqual(["user_id", "student"]);
  expect(fake.op(fake.queries[0], "is")).toEqual(["job_id", null]);
  expect(runAi).toHaveBeenCalledTimes(count < 50 ? 1 : 0);
  expect(response.status).toBe(count < 50 ? 200 : 409);
});

it("preserves consent_required for the import dialog", async () => {
  fake.respond({ count: 0 });
  runAi.mockRejectedValueOnce({ name: "QuotaError", reason: "consent_required" });
  const response = await POST(new Request("https://example.org/api/import", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: "Education and experience building student projects. ".repeat(15) }),
  }));
  expect(response.status).toBe(403);
  expect(await response.json()).toMatchObject({ ok: false, code: "consent_required" });
});
