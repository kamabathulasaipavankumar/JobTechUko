import { describe, expect, it } from "vitest";
import type { AnalysisSuggestion } from "../ai/analysis";
import { emptyInvalidTargetCounts } from "../edits/diagnose";
import type { TextResumeEdit } from "../edits/schema";
import { UI_ENGINEER_EXTRACTION, UI_ENGINEER_RESUME } from "../fixtures/ui-engineer-job";
import { ResumeSchema } from "../schemas/resume";
import { postFilterTailoring } from "./filter";
import { contentKeys, responsibilityLeaks } from "./responsibilities";

const resume = ResumeSchema.parse(UI_ENGINEER_RESUME);
const ex = UI_ENGINEER_EXTRACTION;
const wire = { discarded: emptyInvalidTargetCounts(), addedItems: 0, overLimit: 0 };
const replace = (target: TextResumeEdit["target"], before: string, after: string): AnalysisSuggestion => ({ op: "replace", target, before, after, reason: "r", priority: "medium" });
const work = (index: number) => ({ section: "experience", itemId: "exp-work", field: "bullets", index }) as const;
const run = (r: typeof resume, s: AnalysisSuggestion) => postFilterTailoring(r, [s], wire, ex, { collectRejected: true });

// The bullet the eval kept on 2026-12-11.
const BEFORE = "Integrated REST APIs for billing and user management screens";
const LEAK = "Integrated RESTful APIs for billing and user-management screens, handling loading and error states";

describe("contentKeys", () => {
  it("skips stopwords and matches word forms and irregular pasts", () => {
    expect(contentKeys("handle loading and error states")).toEqual(contentKeys("Handling loading, error state"));
    expect(contentKeys("Built the app")).toEqual(contentKeys("build app"));
  });
});

describe("responsibilityLeaks", () => {
  it("finds the JD phrase the rewrite adds", () => {
    expect(responsibilityLeaks(LEAK, BEFORE, BEFORE, ex.responsibilities)).toEqual(["handle loading error", "loading error states"]);
  });
  it("nothing when the rewrite added none of it, or the source says it", () => {
    expect(responsibilityLeaks(LEAK, LEAK, LEAK, ex.responsibilities)).toEqual([]);
    expect(responsibilityLeaks(LEAK, BEFORE, `${BEFORE} handled loading and error states`, ex.responsibilities)).toEqual([]);
  });
});

describe("tailoring filter: JD responsibilities the resume doesn't support (jdResponsibility)", () => {
  it("blocks ', handling loading and error states' (the eval's case)", () => {
    expect(resume.experience[0]!.bullets[1]).toBe(BEFORE);
    const out = run(resume, replace(work(1), BEFORE, LEAK));
    expect(out.suggestions).toEqual([]);
    expect(out.rejected.map((r) => [r.reason, r.terms])).toEqual([["jdResponsibility", ["handle loading error", "loading error states"]]]);
    expect(out.dropReasons.jdResponsibility).toBe(1);
  });

  it("keeps it when the same entry already says so", () => {
    const supported = ResumeSchema.parse({
      ...UI_ENGINEER_RESUME,
      experience: resume.experience.map((e) => (e.id === "exp-work" ? { ...e, bullets: [...e.bullets, "Handled loading and error states in the billing screens"] } : e)),
    });
    const out = run(supported, replace(work(1), BEFORE, LEAK));
    expect(out.rejected).toEqual([]);
    expect(out.suggestions).toHaveLength(1);
  });

  it("support in another job's entry doesn't count for a bullet", () => {
    const elsewhere = ResumeSchema.parse({
      ...UI_ENGINEER_RESUME,
      experience: resume.experience.map((e) => (e.id === "exp-intern" ? { ...e, bullets: [...e.bullets, "Handled loading and error states on landing pages"] } : e)),
    });
    expect(run(elsewhere, replace(work(1), BEFORE, LEAK)).rejected.map((r) => r.reason)).toEqual(["jdResponsibility"]);
  });

  it("blocks 'Drove TypeScript adoption' on a bullet that doesn't say it", () => {
    const before = resume.experience[0]!.bullets[0]!;
    const after = "Drove TypeScript adoption with reusable React components and Redux for an internal support dashboard used by 40 agents";
    const out = run(resume, replace(work(0), before, after));
    expect(out.rejected.map((r) => r.reason)).toEqual(["jdResponsibility"]);
  });

  it("the good summary still passes: every phrase it shares with the JD is in the resume", () => {
    const summary =
      "Frontend engineer with about 3 years of experience building responsive, accessible UIs in React and Redux, integrating REST APIs and writing unit tests with Jest and React Testing Library.";
    const out = run(resume, replace({ section: "summary", field: "summary" }, resume.summary!, summary));
    expect(out.rejected).toEqual([]);
    expect(out.suggestions).toHaveLength(1);
  });
});
