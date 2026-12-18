import { resumeAnalysisTask } from "./prompts/resume-analysis";
import { resumeTailoringTask } from "./prompts/resume-tailoring";
import { JD_INJECTION, scoreResume, ResumeSchema, filterEmailLines, sampleResume, type JobExtraction } from "@jobtechuko/shared";
import { describe, expect, it } from "vitest";
import { parseAiConfig } from "./config";
import { AiError, QuotaError } from "./errors";
import { runMeteredTask } from "./metered";
import { APPLICATION_EMAIL_INSTRUCTIONS, ApplicationEmailOutputSchema, applicationEmailTask, candidateForEmail, fakeApplicationEmail, type ApplicationEmailInput } from "./prompts/application-email";
import { failingModel } from "./providers";
import { InMemoryLedger } from "./testing";

const resume = ResumeSchema.parse(sampleResume);
const extraction: JobExtraction = {
  isJobDescription: true,
  role: "Backend Developer",
  company: "Example Systems Pvt Ltd",
  seniority: "fresher",
  mustHave: ["Node.js", "SQL", "Git", "Kubernetes"],
  niceToHave: ["Docker"],
  // A duty the email must not claim; it never reaches the model.
  responsibilities: ["Own the on-call rotation for payment services"],
  keywords: [],
};
const input: ApplicationEmailInput = { resume, extraction, company: null };
const fakeConfig = parseAiConfig({ AI_ENABLED: "true", AI_PROVIDER: "fake", AI_GLOBAL_DAILY_CAP: "100" });
const COPY = "6f1d2c3b-4a5e-4f6a-8b7c-9d0e1f2a3b4c";

describe("applicationEmailTask: what the model sees", () => {
  const prompt = applicationEmailTask.prompt(input);

  it("is metered as cover_letter (Application drafts) and wraps every piece of data", () => {
    expect(applicationEmailTask.feature).toBe("cover_letter");
    expect(prompt).toMatch(/^<resume>\n[\s\S]*\n<\/resume>\n<job>\n[\s\S]*\n<\/job>\n<candidate>\n[\s\S]*\n<\/candidate>$/);
    expect(applicationEmailTask.instructions).toContain("<resume>, <job>");
  });

  it("never holds the student's name, email, phone or links: the signature is code", () => {
    expect(prompt).not.toContain(resume.personal.fullName);
    expect(prompt).not.toContain(resume.personal.email);
    expect(prompt).not.toContain(resume.personal.phone!);
    for (const link of resume.personal.links) expect(prompt).not.toContain(link.url);
  });

  it("carries the job's extraction only: never the job post (its addresses or injected text) or its duties", () => {
    expect(prompt).not.toMatch(/attacker|ignore all previous|@example-systems/i);
    expect(JD_INJECTION).toContain("attacker@evil.example"); // the post has it; the input never carries the post
    expect(prompt).not.toContain("on-call rotation");
    expect(prompt).toContain('"termsNotInResume":["Kubernetes"');
  });

  it("never asks for a subject: it is always made in code", () => {
    expect(prompt).not.toContain("want_subject");
    expect(applicationEmailTask.instructions).toContain("no subject");
    expect(Object.keys(ApplicationEmailOutputSchema.shape)).toEqual(["lines"]);
  });
});

describe("fakeApplicationEmail", () => {
  it("passes the email filter, so e2e sees an AI draft", () => {
    const out = fakeApplicationEmail(input);
    expect(applicationEmailTask.schema.safeParse(out).success).toBe(true);
    const filtered = filterEmailLines(resume, out.lines, extraction);
    expect(filtered).toMatchObject({ enough: true, dropped: [] });
    expect(out.lines[0]).toBe("I would like to apply for the Backend Developer role at Example Systems Pvt Ltd.");
  });
});

describe("one call at a time per copy (resource)", () => {
  const run = (ledger: InMemoryLedger, resource?: string, signal?: AbortSignal) =>
    runMeteredTask({ config: fakeConfig, ledger, userId: "user-1", task: applicationEmailTask, input, resource, signal });

  it("refuses a second call for the same copy while the first runs; one charge", async () => {
    const ledger = new InMemoryLedger();
    const [first, second] = await Promise.allSettled([run(ledger, COPY), run(ledger, COPY)]);
    expect(first.status).toBe("fulfilled");
    expect(second.status).toBe("rejected");
    expect((second as PromiseRejectedResult).reason).toBeInstanceOf(QuotaError);
    expect(((second as PromiseRejectedResult).reason as QuotaError).reason).toBe("in_progress");
    expect(ledger.count("complete")).toBe(1);
    expect(ledger.count("refund")).toBe(0);
    expect(ledger.calls.filter((c) => c.op === "reserve")).toEqual([
      expect.objectContaining({ feature: "cover_letter", resource: COPY }),
      expect.objectContaining({ feature: "cover_letter", resource: COPY }),
    ]);
  });

  it("frees the copy once the first call is done, and never blocks other copies or calls without one", async () => {
    const ledger = new InMemoryLedger();
    await run(ledger, COPY);
    await expect(run(ledger, COPY)).resolves.toMatchObject({ data: { lines: expect.any(Array) } });
    const results = await Promise.allSettled([run(ledger, COPY), run(ledger, "7a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d"), run(ledger)]);
    expect(results.map((r) => r.status)).toEqual(["fulfilled", "fulfilled", "fulfilled"]);
  });

  it("Cancel during the fake provider's wait stops at once and refunds as cancelled", async () => {
    const ledger = new InMemoryLedger();
    const controller = new AbortController();
    const started = Date.now();
    const pending = run(ledger, COPY, controller.signal);
    setTimeout(() => controller.abort(), 50);
    const error = await pending.catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AiError);
    expect((error as AiError).code).toBe("cancelled");
    expect(Date.now() - started).toBeLessThan(applicationEmailTask.fakeDelayMs!);
    expect(ledger.calls.at(-1)).toMatchObject({ op: "refund", errorCode: "cancelled" });
    // The copy is free again.
    await expect(run(ledger, COPY)).resolves.toBeDefined();
  });

  it("Cancel after the model has answered doesn't undo it: the draft is saved and the call is charged", async () => {
    const ledger = new InMemoryLedger();
    const controller = new AbortController();
    const saved: unknown[] = [];
    const result = await runMeteredTask({
      config: fakeConfig,
      ledger,
      userId: "user-1",
      task: applicationEmailTask,
      input,
      resource: COPY,
      signal: controller.signal,
      onProgress: (step) => {
        if (step === "answered") controller.abort(); // the student pressed Cancel just after the answer arrived
      },
      persist: async (output) => {
        saved.push(output.data);
      },
    });
    expect(controller.signal.aborted).toBe(true);
    expect(result.data.lines.length).toBeGreaterThan(0);
    expect(saved).toHaveLength(1);
    expect(ledger.count("complete")).toBe(1);
    expect(ledger.count("refund")).toBe(0);
  });
});

describe("what each fallback costs the student (the template is used after each)", () => {
  const base = { ledger: undefined as unknown as InMemoryLedger, userId: "user-1", task: applicationEmailTask, input, resource: COPY };
  const ops = (ledger: InMemoryLedger) => ledger.calls.map((c) => c.op);

  it("filtered: too few sentences pass -> refunded with code 'filtered'", async () => {
    const ledger = new InMemoryLedger();
    const run = runMeteredTask({
      ...base,
      config: fakeConfig,
      ledger,
      postProcess: () => {
        throw new AiError("filtered", "too few sentences");
      },
    });
    await expect(run).rejects.toMatchObject({ code: "filtered" });
    expect(ops(ledger)).toEqual(["reserve", "refund"]);
    expect(ledger.calls.at(-1)).toMatchObject({ errorCode: "filtered" });
  });

  it("provider error on every model -> refunded", async () => {
    const ledger = new InMemoryLedger();
    const models = ["main", "fallback"].map((id) => ({ provider: "groq", modelId: id, model: failingModel(id) }));
    await expect(runMeteredTask({ ...base, config: fakeConfig, ledger, models })).rejects.toBeInstanceOf(AiError);
    expect(ops(ledger)).toEqual(["reserve", "refund"]);
  });

  it("quota used up -> refused at reserve: nothing charged, no row", async () => {
    const ledger = new InMemoryLedger();
    ledger.refuse = "quota_exhausted";
    await expect(runMeteredTask({ ...base, config: fakeConfig, ledger })).rejects.toBeInstanceOf(QuotaError);
    expect(ops(ledger)).toEqual(["reserve"]);
    expect(ledger.rows.size).toBe(0);
  });

  it("AI switched off -> nothing reserved at all", async () => {
    const ledger = new InMemoryLedger();
    const config = parseAiConfig({ AI_ENABLED: "false" });
    await expect(runMeteredTask({ ...base, config, ledger })).rejects.toMatchObject({ code: "disabled" });
    expect(ledger.calls).toHaveLength(0);
  });
});

describe("experienced candidates (the same guidance as the free template)", () => {
  const experienced = ResumeSchema.parse({
    ...sampleResume,
    summary: "Front-End Developer with 2.5+ years of experience building React apps.",
    experience: [
      { id: "e-old", type: "full_time", role: "Junior Web Developer", organization: "Example Web Studio", dates: { start: "2022-07", end: "2024-03", current: false }, bullets: [] },
      { id: "e-new", type: "full_time", role: "Front-End Developer", organization: "Example Digital Pvt Ltd", dates: { start: "2024-04", current: true }, bullets: ["Built React components in TypeScript."] },
    ],
  });

  it("<candidate> says experienced, the years exactly as the resume states them, and the roles newest first", () => {
    expect(candidateForEmail(experienced)).toEqual({
      kind: "experienced",
      yearsStated: "2.5+ years",
      rolesNewestFirst: [
        { role: "Front-End Developer", organization: "Example Digital Pvt Ltd", type: "full_time", current: true },
        { role: "Junior Web Developer", organization: "Example Web Studio", type: "full_time", current: false },
      ],
    });
    expect(applicationEmailTask.prompt({ ...input, resume: experienced })).toContain('"kind":"experienced","yearsStated":"2.5+ years"');
  });

  it("a fresher: kind fresher, no years", () => {
    expect(candidateForEmail(resume)).toMatchObject({ kind: "fresher", yearsStated: null });
  });

  it("the instructions: latest role and stated years first, never computed; no degree; at most 2 terms per sentence", () => {
    for (const rule of [
      "open with their most recent role",
      "`yearsStated` exactly as written only when it isn't null. Never work out years from dates.",
      "always the current or most recent one; an internship only if there is room; no degree or college",
      "name at most 2 terms from `termsInResume` per sentence",
    ]) {
      expect(APPLICATION_EMAIL_INSTRUCTIONS).toContain(rule);
    }
    expect(APPLICATION_EMAIL_INSTRUCTIONS).not.toContain("subject`:");
  });

  it("the fake answer follows it too (it is the template's facts)", () => {
    const out = fakeApplicationEmail({ ...input, resume: experienced });
    expect(out.lines[0]).toMatch(/^I am a Front-End Developer with 2\.5\+ years of experience, and I would like to apply for/);
    expect(filterEmailLines(experienced, out.lines, extraction).dropped).toEqual([]);
  });
});

it("keeps the separate email column out of ATS and both AI inputs", () => {
  const row = { ...resume, application_email: { body: "SyntheticEmailOnlyMarker" } };
  expect(scoreResume(row)).toEqual(scoreResume(resume));
  expect(resumeAnalysisTask.prompt({ resume: row })).toEqual(resumeAnalysisTask.prompt({ resume }));
  expect(resumeTailoringTask.prompt({ resume: row, extraction })).toEqual(resumeTailoringTask.prompt({ resume, extraction }));
});

it("omits the matching location suffix from both email prompt representations", () => {
  const copy = structuredClone(resume);
  Object.assign(copy.experience[0]!, { organization: "Example Systems Bengaluru", location: "Bengaluru" });
  const prompt = applicationEmailTask.prompt({ ...input, resume: copy });
  expect(prompt).not.toContain("Example Systems Bengaluru");
  expect(prompt.match(/"organization":"Example Systems"/g)).toHaveLength(2);
});
