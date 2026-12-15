import type { AiTask, PostProcess } from "@jobtechuko/ai";
import { ResumeSchema, jdHash, sampleResume, type JobExtraction } from "@jobtechuko/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeSupabase } from "@/test/fake-supabase";

const fake = createFakeSupabase();

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => fake.client }));

/** runAi on the task's own fake output, through the caller's real post-process (no ledger, no network). */
const runAi = vi.fn(async (task: AiTask<unknown, unknown>, input: unknown, options: { persist?: (result: { data: unknown }) => Promise<void>; postProcess?: PostProcess<unknown, unknown> } = {}) => {
  const out = task.fake(input);
  // The follow-up (repair round) answers with the repair task's own fake output.
  const followUp = async <I2, O2>(t: AiTask<I2, O2>, i: I2) => t.fake(i);
  const processed = options.postProcess ? await options.postProcess(out, { followUp }) : { data: out };
  await options.persist?.(processed);
  return { data: processed.data, droppedSuggestions: processed.droppedSuggestions, model: "fake" };
});
vi.mock("@/lib/ai/run", () => ({ runAi: (...args: Parameters<typeof runAi>) => runAi(...args) }));

const { NOT_A_JD, runJobMatch, runTailoringProposals } = await import("./run");

const JD = `Software Engineer (Backend) - Graduate hire

We are looking for a fresher to join our payments team.

Responsibilities:
- Build and maintain REST APIs in Node.js and Express
- Write efficient PostgreSQL queries and schemas
- Ship services with Docker on AWS

Requirements:
- B.E./B.Tech in Computer Science or a related field
- Node.js, Express, REST APIs, PostgreSQL, Git
- Docker and AWS basics`;

const extraction: JobExtraction = {
  isJobDescription: true,
  role: "Software Engineer",
  company: null,
  seniority: "fresher",
  mustHave: ["Node.js", "Express", "REST APIs", "PostgreSQL", "Docker"],
  niceToHave: [],
  responsibilities: [],
  keywords: ["Git"],
};
const stored = { v: 1, extraction, promptVersion: 2, createdAt: "2026-12-10T10:00:00.000Z" };
const JOB = "0b9c6a1e-5d4f-4e3a-8b2c-1d0e9f8a7b6c";

beforeEach(() => {
  fake.reset();
  runAi.mockClear();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.spyOn(console, "info").mockImplementation(() => undefined);
});

describe("runJobMatch", () => {
  it("the same JD again reuses the saved job: no AI call, nothing counted", async () => {
    fake.respond({ data: { id: JOB, title: "Software Engineer", company: null, analysis: stored } });
    const result = await runJobMatch({ userId: "user-1", input: { description: `  ${JD.toUpperCase()}  ` } });
    expect(result).toMatchObject({ ok: true, reused: true, job: { id: JOB }, extraction });
    expect(runAi).not.toHaveBeenCalled();
    const [lookup] = fake.queries;
    expect(lookup!.ops).toContainEqual(["eq", "user_id", "user-1"]);
    expect(lookup!.ops).toContainEqual(["eq", "description_hash", jdHash(JD)]); // case and spacing don't make a new job
  });

  it("a new title or company relabels the reused job, still without an AI call", async () => {
    fake.respond({ data: { id: JOB, title: "Software Engineer", company: null, analysis: stored } }, {});
    const result = await runJobMatch({ userId: "user-1", input: { description: JD, company: "Example Payments" } });
    expect(result).toMatchObject({ ok: true, job: { company: "Example Payments" } });
    expect(fake.op(fake.queries[1], "update")).toEqual([{ title: "Software Engineer", company: "Example Payments" }]);
    expect(runAi).not.toHaveBeenCalled();
  });

  it("an extraction by an older prompt version is made again and replaces the stored one", async () => {
    fake.respond({ data: { id: JOB, title: "Software Engineer", company: null, analysis: { ...stored, promptVersion: 1 } } }, { data: { id: JOB } });
    const result = await runJobMatch({ userId: "user-1", input: { description: JD } });
    expect(result).toMatchObject({ ok: true, reused: false, job: { id: JOB } });
    expect(runAi).toHaveBeenCalledOnce();
    const [row] = fake.op(fake.queries[1], "update") as [Record<string, unknown>];
    expect(row).toMatchObject({ description_hash: jdHash(JD), analysis: { promptVersion: 2 } });
  });

  it("a reused extraction keeps only terms its JD contains", async () => {
    const invented = { ...stored, extraction: { ...extraction, keywords: ["Git", "feedback orientation"] } };
    fake.respond({ data: { id: JOB, title: "Software Engineer", company: null, analysis: invented } });
    const result = await runJobMatch({ userId: "user-1", input: { description: JD } });
    expect(result.ok && result.extraction.keywords).toEqual(["Git"]);
  });

  it("a new JD is extracted (job_match) and stored with its hash", async () => {
    fake.respond({ data: null }, { data: { id: JOB } });
    const steps: string[] = [];
    const result = await runJobMatch({ userId: "user-1", input: { description: JD, title: "Backend Engineer" }, onStep: (s) => steps.push(s) });
    expect(result).toMatchObject({ ok: true, reused: false, job: { id: JOB, title: "Backend Engineer" } });
    expect(runAi).toHaveBeenCalledOnce();
    expect(runAi.mock.calls[0]![0].feature).toBe("job_match");
    const [row] = fake.op(fake.queries[1], "insert") as [Record<string, unknown>];
    expect(row).toMatchObject({ user_id: "user-1", title: "Backend Engineer", description: JD, description_hash: jdHash(JD) });
    expect(steps).toContain("stored");
  });

  it("text that isn't a JD is counted but not stored", async () => {
    fake.respond({ data: null });
    const letter = "Dear Hiring Manager, I am writing to apply. I love coding in React and Python. ".repeat(5);
    const result = await runJobMatch({ userId: "user-1", input: { description: letter } });
    expect(result).toEqual({ ok: false, code: "not_a_jd", error: NOT_A_JD });
    expect(runAi).toHaveBeenCalledOnce();
    expect(fake.queries).toHaveLength(1); // the lookup only
  });

  it("the 200-job cap gets its own message", async () => {
    fake.respond({ data: null }, { error: { code: "23514", message: "Job limit reached (200 per account)" } });
    const result = await runJobMatch({ userId: "user-1", input: { description: JD } });
    expect(result).toMatchObject({ ok: false, code: "job_limit" });
  });
});

describe("runTailoringProposals", () => {
  it("returns the filtered AI proposals plus reorders computed in code; never a JD skill the resume lacks", async () => {
    const resume = ResumeSchema.parse(sampleResume);
    const result = await runTailoringProposals({ resume, extraction });
    if (!result.ok) throw new Error(result.error);
    expect(runAi.mock.calls[0]![0].feature).toBe("tailoring");
    const text = result.suggestions.filter((s) => s.op !== "reorder");
    expect(text.length).toBeGreaterThanOrEqual(2);
    expect(text.map((s) => s.id)).toEqual(text.map((_, i) => `s${i + 1}`));
    for (const s of result.suggestions) {
      const after = JSON.stringify("after" in s ? s.after : "");
      expect(after).not.toMatch(/docker/i);
    }
    expect(result.suggestions.some((s) => s.op === "reorder")).toBe(true);
    expect(new Set(result.suggestions.map((s) => s.id)).size).toBe(result.suggestions.length); // ids never collide
  });
});
