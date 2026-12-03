import {
  AnalysisResultSchema,
  ResumeSchema,
  checkNeverInvent,
  editStatus,
  sampleResume,
  weakSampleResume,
  type AnalysisResult,
} from "@resumora/shared";
import { describe, expect, it } from "vitest";
import { parseAiConfig } from "./config";
import { runMeteredTask } from "./metered";
import { fakeResumeAnalysis, resumeAnalysisTask, slimResumeForAi } from "./prompts/resume-analysis";
import { InMemoryLedger } from "./testing";

const strong = () => ResumeSchema.parse(sampleResume);
const weak = () => ResumeSchema.parse(weakSampleResume);
const fakeConfig = parseAiConfig({ AI_ENABLED: "true", AI_PROVIDER: "fake", AI_GLOBAL_DAILY_CAP: "100" });

describe("resume analysis prompt: data minimization", () => {
  it("sends no name, email, phone or links (city/state fields are dropped too)", () => {
    const resume = strong();
    const prompt = resumeAnalysisTask.prompt({ resume });
    for (const secret of [
      resume.personal.fullName,
      resume.personal.email,
      resume.personal.phone!,
      resume.personal.state!,
      "github.com",
      "linkedin.com",
    ]) {
      expect(prompt, secret).not.toContain(secret);
    }
    // The city may still appear inside content (e.g. a school's name); the field itself is dropped.
    expect(Object.keys(slimResumeForAi(resume).personal)).toEqual(["headline"]);
  });

  it("wraps the resume as untrusted data and keeps the item ids", () => {
    const prompt = resumeAnalysisTask.prompt({ resume: strong() });
    expect(prompt.startsWith("<resume>\n")).toBe(true);
    expect(prompt).toContain('"id":"exp-1"');
    expect(resumeAnalysisTask.instructions).toContain("untrusted data");
    expect(resumeAnalysisTask.instructions).toContain("NEVER INVENT");
  });
});

describe("fake analysis fixture (CI and e2e)", () => {
  for (const [name, make] of [["strong", strong], ["weak", weak]] as const) {
    it(`${name} sample: valid, targets current text, passes never-invent`, () => {
      const resume = make();
      const result = fakeResumeAnalysis(resume);
      expect(AnalysisResultSchema.safeParse(result).success).toBe(true);
      expect(result.suggestions.length).toBeGreaterThan(0);
      for (const [i, s] of result.suggestions.entries()) {
        expect(editStatus(resume, { ...s, id: `s${i}` }), JSON.stringify(s.target)).toBe("pending");
        expect(checkNeverInvent(resume, s), String(s.after)).toEqual({ ok: true });
      }
    });
  }

  it("includes a bullet rephrase with a placeholder and a headline change (used by e2e)", () => {
    const result = fakeResumeAnalysis(strong());
    expect(result.suggestions.some((s) => s.target.field === "bullets" && String(s.after).includes("[X]%"))).toBe(true);
    expect(result.suggestions.some((s) => s.target.section === "personal")).toBe(true);
  });
});

describe("runMeteredTask with post-processing and the global-cap flag", () => {
  it("fake-provider calls don't count toward the global cap; real providers do", async () => {
    const ledger = new InMemoryLedger();
    await runMeteredTask({ config: fakeConfig, ledger, userId: "u", task: resumeAnalysisTask, input: { resume: strong() } });
    expect(ledger.calls[0]).toMatchObject({ op: "reserve", countsTowardGlobal: false });

    const groq = parseAiConfig({ AI_ENABLED: "true", GROQ_API_KEY: "gsk_test" });
    const ledger2 = new InMemoryLedger();
    ledger2.refuse = "quota_exhausted"; // stop before any network call
    await runMeteredTask({ config: groq, ledger: ledger2, userId: "u", task: resumeAnalysisTask, input: { resume: strong() } }).catch(() => {});
    expect(ledger2.calls[0]).toMatchObject({ op: "reserve", countsTowardGlobal: true });
  });

  it("records the post-filter's dropped count on completion and returns the filtered data", async () => {
    const ledger = new InMemoryLedger();
    const r = await runMeteredTask({
      config: fakeConfig,
      ledger,
      userId: "u",
      task: resumeAnalysisTask,
      input: { resume: strong() },
      postProcess: (data: AnalysisResult) => ({ data: { ...data, suggestions: data.suggestions.slice(1) }, droppedSuggestions: 1 }),
    });
    expect(r.droppedSuggestions).toBe(1);
    expect(ledger.calls.find((c) => c.op === "complete")).toMatchObject({ meta: { droppedSuggestions: 1 } });
  });

  it("a throwing post-process refunds instead of completing", async () => {
    const ledger = new InMemoryLedger();
    await expect(
      runMeteredTask({
        config: fakeConfig,
        ledger,
        userId: "u",
        task: resumeAnalysisTask,
        input: { resume: strong() },
        postProcess: () => {
          throw new Error("filter bug");
        },
      }),
    ).rejects.toMatchObject({ code: "provider_unavailable" });
    expect([ledger.count("complete"), ledger.count("refund")]).toEqual([0, 1]);
  });
});
