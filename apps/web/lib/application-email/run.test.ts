import { AiError, QuotaError, type AiTask, type PostProcess } from "@jobtechuko/ai";
import { JD_INJECTION, JD_WITH_EMAIL, ResumeSchema, sampleResume, type ApplicationEmail, type JobExtraction } from "@jobtechuko/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeSupabase } from "@/test/fake-supabase";

const fake = createFakeSupabase();

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => fake.client }));

type Options = { resource?: string; persist?: (result: { data: unknown }) => Promise<void>; postProcess?: PostProcess<unknown, unknown> };
/** The model's answer for the next call: the task's fake output by default, or a thrown error. */
let answer: ((input: unknown) => unknown) | Error | null = null;
/** runAi on the task's fake output (or `answer`), through the caller's real post-process and persist. */
const runAi = vi.fn(async (task: AiTask<unknown, unknown>, input: unknown, options: Options = {}) => {
  if (answer instanceof Error) throw answer;
  const out = answer ? answer(input) : task.fake(input);
  // A throw here is what runMeteredTask refunds; the caller then falls back.
  const processed = options.postProcess
    ? await options.postProcess(out, { followUp: async () => { throw new Error("no follow-up"); } })
    : { data: out, droppedSuggestions: undefined };
  await options.persist?.(processed);
  return { data: processed.data, droppedSuggestions: processed.droppedSuggestions, model: "fake" };
});
vi.mock("@/lib/ai/run", () => ({ runAi: (...args: Parameters<typeof runAi>) => runAi(...args) }));

const { draftApplicationEmail, loadCopyForEmail, templateReasonFor, JOB_DELETED, NOT_A_COPY } = await import("./run");

const resume = ResumeSchema.parse(sampleResume);
const extraction: JobExtraction = {
  isJobDescription: true,
  role: "Backend Developer",
  company: "Example Systems Pvt Ltd",
  seniority: "fresher",
  mustHave: ["Node.js", "SQL", "Git"],
  niceToHave: [],
  responsibilities: [],
  keywords: [],
};
const ID = "7d3f5a8e-1c2b-4f6a-9e8d-0a1b2c3d4e5f";
const JOB = "0b9c6a1e-5d4f-4e3a-8b2c-1d0e9f8a7b6c";
const NOW = new Date("2026-12-17T10:00:00.000Z");
const job = (description = JD_WITH_EMAIL) => ({ id: JOB, description, company: null, extraction });
const draft = (mode: "ai" | "template", extra: { to?: string; includePhone?: boolean; description?: string; signal?: AbortSignal } = {}) =>
  draftApplicationEmail({
    userId: "user-1",
    id: ID,
    resume,
    job: job(extra.description),
    request: { mode, to: extra.to ?? "", includePhone: extra.includePhone ?? true },
    signal: extra.signal,
    now: () => NOW,
  });
const stored = () => (fake.op(fake.queries.find((q) => q.ops.some(([m]) => m === "update")), "update")![0] as { application_email: ApplicationEmail }).application_email;
const writes = () => fake.queries.filter((q) => q.ops.some(([m]) => m === "update")).length;

beforeEach(() => {
  fake.reset();
  runAi.mockClear();
  answer = null;
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.spyOn(console, "info").mockImplementation(() => undefined);
});

describe("draftApplicationEmail", () => {
  it("keeps the recipient empty after an explicit clear", async () => {
    fake.respond({ data: { id: ID } });
    expect(await draft("template", { to: "" })).toMatchObject({ ok: true, draft: { to: null } });
  });
  it("[Use free template]: code only, no AI call, stored with reason 'chosen'", async () => {
    fake.respond({ data: { id: ID } });
    const result = await draft("template", { to: "careers@example-systems.example" });
    expect(runAi).not.toHaveBeenCalled();
    // The form sends its initial prefill explicitly.
    expect(result).toMatchObject({ ok: true, draft: { source: "template", templateReason: "chosen", to: "careers@example-systems.example" } });
    expect(stored()).toEqual((result as { draft: ApplicationEmail }).draft);
    const [write] = fake.queries;
    expect(write!.ops).toContainEqual(["eq", "id", ID]);
    expect(write!.ops).toContainEqual(["eq", "user_id", "user-1"]);
    expect(Object.keys(fake.op(write, "update")![0] as object)).toEqual(["application_email"]); // never `data`
  });

  it("[Draft with AI]: one call reserved for this copy, filtered sentences stored as an AI draft", async () => {
    fake.respond({ data: { id: ID } });
    const result = await draft("ai");
    expect(runAi).toHaveBeenCalledTimes(1);
    expect(runAi.mock.calls[0]![2]).toMatchObject({ resource: ID });
    expect(result).toMatchObject({ ok: true, draft: { source: "ai", jobId: JOB, includePhone: true, createdAt: NOW.toISOString() } });
    expect(stored().body).toContain("I would like to apply for the Backend Developer role");
    expect(stored()).not.toHaveProperty("templateReason");
  });

  it("the subject is code for an AI draft too: the default, or the post's job code", async () => {
    fake.respond({ data: { id: ID } });
    const first = await draft("ai");
    expect(runAi.mock.calls[0]![1]).not.toHaveProperty("wantSubject");
    expect(first).toMatchObject({ ok: true, draft: { subject: expect.stringMatching(/^Application for Backend Developer – /) } });
    fake.respond({ data: { id: ID } });
    const coded = await draft("ai", { description: `${JD_WITH_EMAIL}\nJob Code: REQ-2041` });
    expect(coded).toMatchObject({ ok: true, draft: { subject: expect.stringMatching(/ – REQ-2041$/) } });
  });

  it("keeps the recipient the student typed, and their phone choice", async () => {
    fake.respond({ data: { id: ID } });
    const result = await draft("ai", { to: "hr@other.example", includePhone: false });
    expect(result).toMatchObject({ ok: true, draft: { to: "hr@other.example", includePhone: false } });
  });

  it("never prefills the injected address: the final recipient for the injection post is empty", async () => {
    fake.respond({ data: { id: ID } });
    const result = await draft("ai", { description: JD_INJECTION });
    expect(result).toMatchObject({ ok: true, draft: { to: null } });
  });

  it("too few sentences pass the filter: refunded (thrown) and the template is stored, reason 'filtered'", async () => {
    answer = () => ({ subject: null, lines: ["I have 10 years of experience with Kubernetes.", "I am a passionate team player.", "Thank you."] });
    fake.respond({ data: { id: ID } });
    const result = await draft("ai");
    expect(result).toMatchObject({ ok: true, draft: { source: "template", templateReason: "filtered" } });
    expect(stored().body).toContain("I am applying for the Backend Developer role");
    expect(stored().body).not.toMatch(/Kubernetes|passionate/);
    expect(console.info).toHaveBeenCalledWith("application email dropped sentences", expect.objectContaining({ neverInvent: 1, cliche: 1 }));
  });

  it.each([
    ["AI is off", new AiError("disabled"), "ai_off"],
    ["AI is misconfigured", new AiError("misconfigured"), "ai_off"],
    ["the monthly allowance is used up", new QuotaError("quota_exhausted"), "quota"],
    ["today's AI limit is reached", new QuotaError("user_daily_cap"), "quota"],
    ["the global cap is reached", new QuotaError("global_cap"), "quota"],
    ["the provider fails", new AiError("provider_unavailable"), "error"],
    ["the model is rate limited", new AiError("rate_limited"), "error"],
    ["the answer is invalid", new AiError("invalid_output"), "error"],
    ["the ledger is down", new Error("reserve_usage failed: 57P01"), "error"],
  ])("falls back to the template when %s", async (_label, error, reason) => {
    answer = error;
    fake.respond({ data: { id: ID } });
    expect(await draft("ai")).toMatchObject({ ok: true, draft: { source: "template", templateReason: reason } });
  });

  it("a draft already being made for this copy: 409, nothing stored, no template", async () => {
    answer = new QuotaError("in_progress");
    const result = await draft("ai");
    expect(result).toEqual({
      ok: false,
      status: 409,
      code: "in_progress",
      error: "An email for this resume is already being drafted. Wait for it to finish, then try again.",
    });
    expect(writes()).toBe(0);
  });

  it.each([
    ["Cancel", new AiError("cancelled"), 499],
    ["no consent", new QuotaError("consent_required"), 403],
    ["the AI draft couldn't be saved", new AiError("save_failed"), 500],
  ])("%s: an error, nothing stored, no template", async (_label, error, status) => {
    answer = error;
    expect(await draft("ai")).toMatchObject({ ok: false, status });
    expect(writes()).toBe(0);
  });

  it("a failed write answers 500", async () => {
    fake.respond({ error: { code: "08006" } });
    expect(await draft("template")).toMatchObject({ ok: false, status: 500, code: "save_failed" });
  });
});

describe("templateReasonFor", () => {
  it("has no fallback for a running call, Cancel, consent or a save problem", () => {
    for (const e of [new QuotaError("in_progress"), new QuotaError("consent_required"), new AiError("cancelled"), new AiError("save_rejected")]) {
      expect(templateReasonFor(e)).toBeNull();
    }
  });
});

describe("loadCopyForEmail", () => {
  const stored = { v: 1, extraction, promptVersion: 2, createdAt: "2026-12-10T10:00:00.000Z" };

  it("loads the user's copy and its job", async () => {
    fake.respond(
      { data: { data: resume, job_id: JOB, base_resume_id: "base-1" } },
      { data: { id: JOB, title: "Backend Developer", company: "Example Systems Pvt Ltd", description: JD_WITH_EMAIL, analysis: stored } },
    );
    const loaded = await loadCopyForEmail("user-1", ID);
    expect(loaded).toMatchObject({ ok: true, id: ID, job: { id: JOB, description: JD_WITH_EMAIL, company: "Example Systems Pvt Ltd" } });
    for (const q of fake.queries) expect(q.ops).toContainEqual(["eq", "user_id", "user-1"]);
  });

  it("refuses a base resume and a copy whose job was deleted", async () => {
    fake.respond({ data: { data: resume, job_id: null, base_resume_id: null } });
    expect(await loadCopyForEmail("user-1", ID)).toEqual({ ok: false, status: 422, error: NOT_A_COPY, code: "not_a_copy" });
    fake.respond({ data: { data: resume, job_id: null, base_resume_id: "base-1" } });
    expect(await loadCopyForEmail("user-1", ID)).toEqual({ ok: false, status: 422, error: JOB_DELETED, code: "job_deleted" });
  });

  it("answers 404 for a missing or foreign resume and a bad id", async () => {
    fake.respond({ data: null });
    expect(await loadCopyForEmail("user-1", ID)).toMatchObject({ ok: false, status: 404 });
    expect(await loadCopyForEmail("user-1", "not-a-uuid")).toMatchObject({ ok: false, status: 404 });
  });
});
