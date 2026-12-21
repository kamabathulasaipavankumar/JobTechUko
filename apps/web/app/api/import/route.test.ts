import { beforeEach, expect, it, vi } from "vitest";
import { ResumeSchema, sampleResume } from "@jobtechuko/shared";
import { layoutPdf, scannedPdf, twoColumnPdf } from "@/test/fixtures/import/fixtures";
import { createFakeSupabase } from "@/test/fake-supabase";

const draft = ResumeSchema.parse(sampleResume);
const fake = createFakeSupabase();
const runAi = vi.fn(async () => ({ data: {} }));
vi.mock("@jobtechuko/ai", () => ({ resumeImportTask: {} }));
vi.mock("@/lib/ai/run", () => ({ runAi }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth", async () => ({
  readProfile: (await import("@/test/current-profile")).currentProfile,
  getApiUser: async () => ({ id: "student" }),
}));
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

async function upload(bytes: Uint8Array) {
  fake.respond({ count: 0 });
  const body = new FormData();
  body.set("file", new File([Uint8Array.from(bytes)], "synthetic.pdf", { type: "application/pdf" }));
  const response = await POST(new Request("https://example.org/api/import", { method: "POST", body }));
  return response.json();
}

it("adds only inactive metadata after the single existing import call", async () => {
  runAi.mockResolvedValueOnce({ data: { resume: draft } });
  const result = await upload(layoutPdf("campus"));
  expect(runAi).toHaveBeenCalledTimes(1);
  expect(result.resume.meta.style.originalLayout.options.headerAlign).toBe("center");
  delete result.resume.meta.style;
  expect(result.resume).toEqual(draft);
});

it("keeps two-column text import and rejects scans before metering", async () => {
  runAi.mockResolvedValueOnce({ data: { resume: draft } });
  expect(await upload(twoColumnPdf())).toMatchObject({ ok: true, layoutSkipReason: "two_column", resume: draft });
  expect(await upload(scannedPdf())).toMatchObject({ ok: false, code: "scanned" });
  expect(runAi).toHaveBeenCalledTimes(1);
});

it("denies an old notice before reading the upload, checking limits or spending quota", async () => {
  const auth = await import("@/lib/auth");
  const profile = vi.spyOn(auth, "readProfile").mockResolvedValueOnce({
    consentVersion: "2026-12-03", fullName: null, gettingStartedDismissedAt: null,
  });
  try {
    const request = new Request("https://example.org/api/import", { method: "POST", body: "unread" });
    const response = await POST(request);
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ reason: "consent_required" });
    expect(request.bodyUsed).toBe(false);
    expect(fake.queries).toHaveLength(0);
    expect(runAi).not.toHaveBeenCalled();
  } finally {
    profile.mockRestore();
  }
});
