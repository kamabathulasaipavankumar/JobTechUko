import { parseAiConfig } from "@jobtechuko/ai";
import { ResumeSchema, sampleResume } from "@jobtechuko/shared";
import { beforeEach, expect, it, vi } from "vitest";
import { createFakeSupabase } from "@/test/fake-supabase";

const fake = createFakeSupabase();
const usageId = "0b9c6a1e-5d4f-4e3a-8b2c-1d0e9f8a7b6c";
const rpc = vi.fn(async (name: string, args: unknown) => ({
  data: name === "reserve_usage" ? { ok: true, id: usageId, source: "plan" } : !!args,
  error: null,
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => fake.client }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ rpc }) }));
vi.mock("@/lib/auth", async () => ({
  readProfile: (await import("@/test/current-profile")).currentProfile,
  getCurrentUser: async () => ({ id: "user" }),
}));
vi.mock("@/lib/env.server", () => ({ getAiConfig: () => parseAiConfig({ AI_ENABLED: "true", AI_PROVIDER: "fake" }) }));

const { runResumeAnalysis } = await import("./analysis-run");
const { runJobMatch } = await import("../tailoring/run");
const { saveReviewed } = await import("./ledger");
const analyze = () => runResumeAnalysis({ userId: "user", id: "resume", resume: ResumeSchema.parse(sampleResume) });
const calls = () => rpc.mock.calls.map(([name]) => name);

beforeEach(() => {
  fake.reset();
  rpc.mockClear();
});

it.each([{ status: 503, error: { code: "write_failed" } }, { status: 0, error: { code: "" } }])("refunds an analysis on a server or network error %j", async (write) => {
  fake.respond(write);
  expect(await analyze()).toMatchObject({ ok: false });
  expect(fake.op(fake.queries[0], "update")).toBeDefined();
  expect(calls()).toEqual(["reserve_usage", "refund_usage"]);
  expect(rpc.mock.calls[1]?.[1]).toMatchObject({ p_id: usageId, p_error: "save_failed" });
});

it("completes a saved analysis", async () => {
  fake.respond({ data: { id: "resume" } });
  expect(await analyze()).toMatchObject({ ok: true });
  expect(calls()).toEqual(["reserve_usage", "complete_usage"]);
});

it("refunds a generated job match when the insert fails", async () => {
  fake.respond({}, { status: 500, error: { code: "write_failed" } });
  const description = "Software Engineer. Responsibilities: Build REST APIs. Requirements: Node.js, PostgreSQL, Git and Docker.";
  expect(await runJobMatch({ userId: "user", input: { description } })).toMatchObject({ code: "store_failed" });
  expect(calls()).toEqual(["reserve_usage", "refund_usage"]);
});

it.each(["import", "tailoring"] as const)("settles the %s receipt from the actual insert outcome", async (feature) => {
  for (const saved of [true, false]) {
    await saveReviewed("user", feature, usageId, async () => ({ data: saved ? { id: "resume" } : null, error: saved ? null : { code: "08006" } }));
    expect(rpc).toHaveBeenLastCalledWith("settle_review_save", {
      p_id: usageId, p_feature: feature, p_user: "user", p_saved: saved,
    });
  }
});

it("refunds the import receipt on a failed reviewed insert", async () => {
  const { createImportedResume } = await import("@/app/(app)/resume/import/actions");
  fake.respond({ error: { code: "08006" } });
  const data = ResumeSchema.parse(sampleResume);
  expect((await createImportedResume({ title: "Test", template: "classic", data, usageId })).ok).toBe(false);
  expect(rpc).toHaveBeenCalledWith("settle_review_save", {
    p_user: "user", p_feature: "import", p_id: usageId, p_saved: false,
  });
});

it.each([
  { status: 400, error: { code: "08006" } },
  { status: 403, error: { code: "42501" } },
  { status: 406, error: { code: "PGRST116" } },
  { status: 422, error: { code: "bad_data" } },
  { status: 429, error: { code: "limit" } },
  { status: 500, error: { code: "23514", message: "Resume limit reached" } },
  { data: null },
])("keeps charges on client rejection or limit %j", async (write) => {
  fake.respond(write);
  expect(await analyze()).toMatchObject({ ok: false, code: "ai:save_rejected" });
  expect(calls()).toEqual(["reserve_usage", "complete_usage"]);
  for (const feature of ["import", "tailoring"] as const) {
    await saveReviewed("user", feature, usageId, async () => ({ data: null, error: null, ...write }));
    expect(rpc).toHaveBeenLastCalledWith("settle_review_save", {
      p_id: usageId, p_user: "user", p_feature: feature, p_saved: true,
    });
  }
});

it("closes the receipt for a malformed import without inserting", async () => {
  const { createImportedResume } = await import("@/app/(app)/resume/import/actions");
  expect((await createImportedResume({ usageId, data: {} })).ok).toBe(false);
  expect(fake.queries).toHaveLength(0);
  expect(rpc).toHaveBeenCalledWith("settle_review_save", expect.objectContaining({ p_id: usageId, p_saved: true }));
});

it("charges a match rejected by the job limit", async () => {
  fake.respond({}, { status: 400, error: { code: "23514", message: "Job limit reached" } });
  const description = "Software Engineer. Responsibilities: Build REST APIs. Requirements: Node.js, PostgreSQL, Git and Docker.";
  expect(await runJobMatch({ userId: "user", input: { description } })).toMatchObject({ code: "job_limit" });
  expect(calls()).toEqual(["reserve_usage", "complete_usage"]);
});

it("refunds the losing AI write when a template wins the same empty draft", async () => {
  const { draftApplicationEmail } = await import("../application-email/run");
  const common = {
    userId: "user", id: "copy", resume: ResumeSchema.parse(sampleResume),
    job: { id: usageId, description: "Backend Developer", company: "Example", extraction: {
      isJobDescription: true, role: "Backend Developer", company: "Example", seniority: "fresher" as const,
      mustHave: ["Node.js"], niceToHave: [], responsibilities: [], keywords: [],
    } },
  };
  let unblock!: () => void;
  const pending = new Promise<void>(resolve => { unblock = resolve; });
  rpc.mockImplementationOnce(async () => {
    await pending;
    return { data: { ok: true, id: usageId, source: "plan" }, error: null };
  });
  const ai = draftApplicationEmail({ ...common, request: { mode: "ai", to: "", includePhone: true } });
  await vi.waitFor(() => expect(calls()).toEqual(["reserve_usage"]));
  fake.respond({ data: { id: "copy" } }, { data: null });
  expect(await draftApplicationEmail({ ...common, request: { mode: "template", to: "", includePhone: true } })).toMatchObject({ ok: true });
  unblock();
  expect(await ai).toMatchObject({ ok: false, status: 409, code: "replaced" });
  expect(fake.queries).toHaveLength(2);
  expect(fake.op(fake.queries[1], "is")).toEqual(["application_email", null]);
  expect(calls()).toEqual(["reserve_usage", "refund_usage"]);
  expect(rpc.mock.calls[1]![1]).toMatchObject({ p_error: "save_failed" });
});
