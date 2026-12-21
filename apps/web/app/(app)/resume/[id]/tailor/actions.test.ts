import { ResumeSchema, SCORE_VERSION, hashResumeContent, sampleResume, type JobExtraction, type Resume } from "@jobtechuko/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeSupabase } from "@/test/fake-supabase";

const fake = createFakeSupabase();
const rpc = vi.fn(async () => ({ data: true, error: null }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ rpc }) }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth", async () => ({
  readProfile: (await import("@/test/current-profile")).currentProfile,
  getCurrentUser: async () => ({ id: "user-1", email: "asha@example.com" }),
}));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => fake.client }));

const BASE = "7d3f5a8e-1c2b-4f6a-9e8d-0a1b2c3d4e5f";
const JOB = "0b9c6a1e-5d4f-4e3a-8b2c-1d0e9f8a7b6c";
const base = ResumeSchema.parse(sampleResume);
base.meta.sectionOrder.reverse(); // Tailoring must retain a custom order.
const extraction: JobExtraction = {
  isJobDescription: true,
  role: "Software Engineer",
  company: "Example Payments",
  seniority: "fresher",
  mustHave: ["Node.js", "REST APIs", "PostgreSQL", "Docker"],
  niceToHave: [],
  responsibilities: [],
  keywords: ["Express"],
};

const loadBase = vi.fn(async (): Promise<{ ok: true; id: string; resume: Resume } | { ok: false; status: 404; error: string }> => ({
  ok: true,
  id: BASE,
  resume: base,
}));
const loadJob = vi.fn(async () => ({
  ok: true as const,
  job: { id: JOB, title: "Software Engineer", company: "Example Payments" },
  extraction,
}));
vi.mock("@/lib/ai/analysis-run", () => ({ loadResumeForAnalysis: () => loadBase() }));
vi.mock("@/lib/tailoring/run", () => ({ loadJob: () => loadJob() }));

const { createTailoredResume } = await import("./actions");

/** The base with its summary reworded to name Express in a prominent place (what an accepted proposal does). */
const tailored = (): Resume => ({ ...base, summary: `${base.summary} Built REST APIs with Express.` });

beforeEach(() => {
  fake.reset();
  loadBase.mockClear();
  loadJob.mockClear();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("createTailoredResume", () => {
  it("inserts a NEW row linked to its base and job, with scores computed on the server", async () => {
    fake.respond({ data: { id: "copy-id" } }, {});
    const result = await createTailoredResume({ baseId: BASE, jobId: JOB, data: tailored() });
    expect(result).toEqual({ ok: true, id: "copy-id" });

    const [insert, hash] = fake.queries;
    expect(insert!.table).toBe("resumes");
    const [row] = fake.op(insert, "insert") as [Record<string, unknown>];
    expect(row).toMatchObject({
      user_id: "user-1",
      title: "Ananya's resume — Software Engineer @ Example Payments",
      data: tailored(),
      job_id: JOB,
      base_resume_id: BASE,
      content_hash: hashResumeContent(tailored()),
    });
    const t = row.tailoring as { scoreVersion: number; matchBefore: number; matchAfter: number; baseHash: string };
    expect(t.scoreVersion).toBe(SCORE_VERSION);
    expect(t.matchAfter).toBeGreaterThan(t.matchBefore); // Express moved into the summary: full credit
    expect(t.baseHash).toBe(hashResumeContent(base));

    // The base is only given its content_hash when it has none: never its data.
    expect(hash!.table).toBe("resumes");
    expect(fake.op(hash, "update")).toEqual([{ content_hash: hashResumeContent(base) }]);
    expect(hash!.ops).toContainEqual(["eq", "id", BASE]);
    expect(hash!.ops).toContainEqual(["eq", "user_id", "user-1"]);
    expect(hash!.ops).toContainEqual(["is", "content_hash", null]);
  });

  it("ignores scores sent by the client", async () => {
    fake.respond({ data: { id: "copy-id" } }, {});
    await createTailoredResume({ baseId: BASE, jobId: JOB, data: base, tailoring: { matchBefore: 0, matchAfter: 100 } });
    const [row] = fake.op(fake.queries[0], "insert") as [{ tailoring: { matchBefore: number; matchAfter: number } }];
    expect(row.tailoring.matchAfter).toBe(row.tailoring.matchBefore); // unchanged document, same score
  });

  it("keeps the student's own skills (\"Added by you\") on the copy's tailoring metadata, within the 8 KB cap", async () => {
    const docker = { id: "u1", term: "Docker", level: "familiar" as const, entry: null };
    fake.respond({ data: { id: "copy-id" } }, {});
    await createTailoredResume({ baseId: BASE, jobId: JOB, data: base, userAdded: [docker] });
    const [row] = fake.op(fake.queries[0], "insert") as [{ tailoring: { userAdded?: unknown[] } }];
    expect(row.tailoring.userAdded).toEqual([docker]);

    // 20 long lines would pass 8 KB: the lines are cut, the skills kept.
    fake.reset();
    fake.respond({ data: { id: "copy-id" } }, {});
    const long = Array.from({ length: 20 }, (_, i) => ({
      id: `user-skill-number-${i}`,
      term: "Docker",
      jobTerm: "Docker",
      level: "working" as const,
      entry: { section: "projects" as const, itemId: "p".repeat(100), line: "y".repeat(200) },
    }));
    await createTailoredResume({ baseId: BASE, jobId: JOB, data: base, userAdded: long });
    const [big] = fake.op(fake.queries[0], "insert") as [{ tailoring: Record<string, unknown> & { userAdded?: Array<{ term: string }> } }];
    expect(new TextEncoder().encode(JSON.stringify(big.tailoring)).length).toBeLessThanOrEqual(8_000);
    expect(big.tailoring.userAdded?.map((u) => u.term)).toEqual(long.map((u) => u.term));

    // More than 20, or a too-long skill: refused like any invalid input.
    expect((await createTailoredResume({ baseId: BASE, jobId: JOB, data: base, userAdded: [...long, docker] })).ok).toBe(false);
  });

  it("rejects a non-skill even when the extractor labelled it required or the client omitted userAdded", async () => {
    const term = "Founding Engineer";
    const job = await loadJob();
    const forged = { ...job, extraction: { ...extraction, mustHave: [term] } };
    loadJob.mockResolvedValueOnce(forged).mockResolvedValueOnce(forged);
    const data = structuredClone(base);
    data.skills[0]!.skills.push(term);
    for (const userAdded of [[{ id: "u1", term, level: "working", entry: null }], undefined]) {
      const result = await createTailoredResume({ baseId: BASE, jobId: JOB, data, userAdded });
      expect(result).toEqual({ ok: false, error: "Only skills listed for this job can be added." });
    }
    expect(fake.queries).toHaveLength(0);
  });

  it("refuses an invalid document before any query", async () => {
    const result = await createTailoredResume({ baseId: BASE, jobId: JOB, data: { ...base, personal: { ...base.personal, email: "" } } });
    expect(result.ok).toBe(false);
    expect(fake.queries).toHaveLength(0);
    expect(loadBase).not.toHaveBeenCalled();
  });

  it("refuses a base that isn't the user's (or is gone), without inserting", async () => {
    loadBase.mockResolvedValueOnce({ ok: false, status: 404, error: "Resume not found. It may have been deleted." });
    const result = await createTailoredResume({ baseId: BASE, jobId: JOB, data: base });
    expect(result).toEqual({ ok: false, error: "Resume not found. It may have been deleted." });
    expect(fake.queries).toHaveLength(0);
  });

  it("refunds the tailoring receipt if saving the reviewed copy fails", async () => {
    fake.respond({ error: { code: "08006" } });
    const usageId = "882c4fb0-7df4-40ee-bfa1-15bea1ae0b86";
    expect((await createTailoredResume({ usageId, baseId: BASE, jobId: JOB, data: base })).ok).toBe(false);
    expect(rpc).toHaveBeenCalledWith("settle_review_save", {
      p_user: "user-1", p_feature: "tailoring", p_id: usageId, p_saved: false,
    });
  });

  it("the 200-copy cap gets its own message; other errors stay generic", async () => {
    fake.respond({ error: { code: "23514", message: "Tailored resume limit reached (200 per account)" } });
    expect(await createTailoredResume({ baseId: BASE, jobId: JOB, data: base })).toEqual({
      ok: false,
      error: "You've reached 200 tailored resumes. Delete ones you don't need, then try again.",
    });
    fake.respond({ error: { code: "08006", message: "connection failure at 10.0.0.1" } });
    expect(await createTailoredResume({ baseId: BASE, jobId: JOB, data: base })).toEqual({
      ok: false,
      error: "Couldn't save the tailored resume. Check your connection and try again.",
    });
  });
});
