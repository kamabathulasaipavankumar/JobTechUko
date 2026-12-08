import {
  AnalysisResultSchema,
  ResumeSchema,
  checkNeverDrop,
  checkNeverInvent,
  checkUnverifiedClaims,
  trimUnverifiedOutcome,
  emptyInvalidTargetCounts,
  editStatus,
  sampleResume,
  weakSampleResume,
  type AnalysisResult,
} from "@resumora/shared";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { parseAiConfig } from "./config";
import { runMeteredTask } from "./metered";
import {
  AnalysisTaskOutputSchema,
  AnalysisWireSchema,
  analysisFromWire,
  analysisToWire,
  fakeResumeAnalysis,
  RESUME_ANALYSIS_INSTRUCTIONS,
  resumeAnalysisTask,
  slimResumeForAi,
} from "./prompts/resume-analysis";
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
    it(`${name} sample: valid, targets current text, passes never-invent, no-praise, no-outcome and never-drop`, () => {
      const resume = make();
      const result = fakeResumeAnalysis(resume);
      expect(AnalysisResultSchema.safeParse(result).success).toBe(true);
      expect(result.suggestions.length).toBeGreaterThan(0);
      for (const [i, s] of result.suggestions.entries()) {
        expect(editStatus(resume, { ...s, id: `s${i}` }), JSON.stringify(s.target)).toBe("pending");
        expect(checkNeverInvent(resume, s), String(s.after)).toEqual({ ok: true });
        expect(checkUnverifiedClaims(resume, s), String(s.after)).toEqual({ ok: true });
        expect(trimUnverifiedOutcome(resume, s).status, String(s.after)).toBe("unchanged");
        expect(checkNeverDrop(resume, s), String(s.after)).toEqual({ ok: true });
      }
    });
  }

  it("includes a bullet rephrase with a placeholder and a headline change (used by e2e)", () => {
    const result = fakeResumeAnalysis(strong());
    expect(result.suggestions.some((s) => s.target.field === "bullets" && String(s.after).includes("[N] users"))).toBe(true);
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
    ).rejects.toMatchObject({ code: "provider_unavailable", attempts: ["after model: Error"] });
    expect([ledger.count("complete"), ledger.count("refund")]).toEqual([0, 1]);
  });
});

describe("analysis wire format (strict mode)", () => {
  const wireEdit = (over: Partial<Record<string, unknown>> = {}) => ({
    op: "replace",
    target: { section: "personal", itemId: null, field: "headline", index: null },
    before: "Old headline",
    after: "New headline",
    reason: "Clearer.",
    priority: "high",
    ...over,
  });
  const wire = (suggestions: unknown[]) => ({
    summary: "Good start.",
    strengths: ["a", " ", "b", "c", "d", "e", "f"],
    gaps: [],
    sections: [{ section: "summary", feedback: "Shorter." }],
    suggestions,
  });

  it("every object property is required (strict mode needs it); optional fields are null instead", () => {
    const schema = z.toJSONSchema(AnalysisWireSchema) as Record<string, unknown>;
    const objects: Array<{ properties: Record<string, unknown>; required?: string[] }> = [];
    const walk = (node: unknown) => {
      if (!node || typeof node !== "object") return;
      const n = node as { type?: unknown; properties?: Record<string, unknown>; required?: string[] };
      if (n.type === "object" && n.properties) objects.push(n as (typeof objects)[number]);
      Object.values(node).forEach(walk);
    };
    walk(schema);
    expect(objects.length).toBeGreaterThan(2);
    for (const o of objects) expect(o.required?.sort()).toEqual(Object.keys(o.properties).sort());
  });

  it("round-trips the fake analysis (the fake provider answers in the wire shape)", () => {
    for (const resume of [strong(), weak()]) {
      const result = fakeResumeAnalysis(resume);
      const back = AnalysisTaskOutputSchema.parse(analysisFromWire(AnalysisWireSchema.parse(analysisToWire(result))));
      expect(back).toEqual({ ...result, discarded: emptyInvalidTargetCounts() });
    }
  });

  it("drops (and counts) proposals that aren't valid edits, and trims lists, without failing the analysis", () => {
    const out = AnalysisTaskOutputSchema.parse(
      analysisFromWire(
        wire([
          wireEdit(),
          wireEdit({ before: null }), // fill an empty field: before ""
          wireEdit({ op: "add", before: null, after: null }), // nothing to add
          wireEdit({ op: "remove", before: null, after: null }), // nothing to remove
          ...Array.from({ length: 9 }, () => wireEdit()),
        ]),
      ),
    );
    expect(out.strengths).toEqual(["a", "b", "c", "d", "e"]);
    expect(out.suggestions).toHaveLength(8);
    expect(out.suggestions[0]).toEqual({
      op: "replace",
      target: { section: "personal", field: "headline" },
      before: "Old headline",
      after: "New headline",
      reason: "Clearer.",
      priority: "high",
    });
    expect(out.suggestions[1]).toMatchObject({ before: "" });
    // add/remove on a text field (the headline): fieldNotEditable; three beyond the cap of 8: invalidShape
    expect(out.discarded).toEqual({ ...emptyInvalidTargetCounts(), fieldNotEditable: 2, invalidShape: 3 });
  });

  it("one suggestion for a non-editable section or field is dropped, not the whole analysis (Groq rejects enum misses)", () => {
    const answer = wire([
      wireEdit(),
      wireEdit({ target: { section: "certifications", itemId: "c1", field: "name", index: null } }),
      wireEdit({ target: { section: "languages", itemId: "l1", field: "proficiency", index: null } }),
      wireEdit({ target: { section: "projects", itemId: "p1", field: "name", index: null } }), // section ok, field not
      wireEdit({ target: { section: "toString", itemId: null, field: "headline", index: null } }), // no prototype lookups
      wireEdit({ op: "rewrite" }),
    ]);
    answer.sections.push({ section: "contact", feedback: "Add a LinkedIn link." }, { section: "languages", feedback: "Fine." });
    // The wire schema itself accepts any names, so Groq's validator can't reject the response over one item.
    expect(AnalysisWireSchema.safeParse(answer).success).toBe(true);
    const out = AnalysisTaskOutputSchema.parse(analysisFromWire(answer));
    expect(out.suggestions).toHaveLength(1);
    expect(out.suggestions[0]!.target).toEqual({ section: "personal", field: "headline" });
    // certifications + languages: section; projects.name: field; toString: section (no prototype lookups); rewrite: shape
    expect(out.discarded).toEqual({ ...emptyInvalidTargetCounts(), sectionNotEditable: 3, fieldNotEditable: 1, invalidShape: 1 });
    expect(out.sections.map((s) => s.section)).toEqual(["summary", "languages"]);
  });

  it("the JSON schema sent to Groq has no enums (an enum miss would fail the whole response)", () => {
    expect(JSON.stringify(z.toJSONSchema(AnalysisWireSchema))).not.toContain('"enum"');
  });

  it("priority: the model's rating is kept; an unknown or missing value reads as medium", () => {
    const out = AnalysisTaskOutputSchema.parse(
      analysisFromWire(wire([wireEdit({ priority: "HIGH" }), wireEdit({ priority: "low" }), wireEdit({ priority: "urgent" })])),
    );
    expect(out.suggestions.map((s) => s.priority)).toEqual(["high", "low", "medium"]);
    expect(out.discarded).toEqual(emptyInvalidTargetCounts());
  });

  it("the fake analysis rates its suggestions (bullets high, headline medium, skills low)", () => {
    const priorities = fakeResumeAnalysis(strong()).suggestions.map((s) => [s.target.field, s.priority]);
    expect(priorities).toContainEqual(["bullets", "high"]);
    expect(priorities).toContainEqual(["headline", "medium"]);
  });

  it("prompt v6: summaries reuse the resume's own technologies, no generic phrases; ids copied exactly", () => {
    const text = RESUME_ANALYSIS_INSTRUCTIONS;
    expect(text).toContain("may only name technologies, tools and skills that already appear in the resume");
    for (const phrase of ["modern UI frameworks", "various technologies"]) expect(text).toContain(phrase);
    expect(text).toContain(`Copy each item's "id" exactly`);
  });

  it("prompt v7: no unverifiable praise, with a stated-facts example", () => {
    const text = RESUME_ANALYSIS_INSTRUCTIONS;
    expect(text).toContain("NO UNVERIFIABLE PRAISE");
    for (const phrase of ["proven ability", "expert", "extensive experience", "high-traffic", "large-scale", "industry-leading"]) {
      expect(text).toContain(phrase);
    }
    expect(text).toContain('"handling about 300 orders a day", not "high-traffic"');
  });

  it("prompt v8: state only outcomes the resume gives, with a bad/good example", () => {
    const text = RESUME_ANALYSIS_INSTRUCTIONS;
    expect(text).toContain("Only state an outcome or result if the resume already states it.");
    expect(text).toContain("Describe what the student did, not what it achieved, unless the resume gives the result.");
    expect(text).toContain(", improving performance.");
    expect(resumeAnalysisTask.version).toBe(8);
  });

  it("the task asks for the wire schema in strict mode", () => {
    expect(resumeAnalysisTask.strictSchema).toBe(true);
    expect(resumeAnalysisTask.wire?.schema).toBe(AnalysisWireSchema);
  });
});
