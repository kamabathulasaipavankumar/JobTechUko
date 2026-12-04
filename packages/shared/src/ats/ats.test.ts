import { describe, expect, it } from "vitest";
import { sampleResume } from "../fixtures/sample-resume";
import { weakSampleResume } from "../fixtures/weak-sample-resume";
import { createEmptyResume } from "../resume-factory";
import { ResumeSchema, type Resume } from "../schemas/resume";
import { ATS_RULE_HELP, atsTipKey } from "./help";
import { ATS_RULES, ATS_WEIGHTS, atsBand, scoreResume } from "./score";

const strong = () => ResumeSchema.parse(sampleResume);
const weak = () => ResumeSchema.parse(weakSampleResume);

describe("scoreResume", () => {
  it("scores the strong sample high and the weak sample clearly lower", () => {
    const s = scoreResume(strong());
    const w = scoreResume(weak());
    expect(s.score).toBeGreaterThanOrEqual(85);
    expect(s.band).toBe("strong");
    expect(w.score).toBeLessThan(60);
    expect(w.band).toBe("needs_work");
    expect(s.score - w.score).toBeGreaterThanOrEqual(25);
  });

  it("an empty resume gets no free consistency points", () => {
    const e = scoreResume(createEmptyResume({ fullName: "A B", email: "a@b.co" }));
    expect(e.categories.find((c) => c.key === "consistency")!.score).toBe(0);
    expect(e.score).toBeLessThan(20);
  });

  it("categories use the published weights and add up to the score", () => {
    const r = scoreResume(strong());
    expect(Object.fromEntries(r.categories.map((c) => [c.key, c.max]))).toEqual(ATS_WEIGHTS);
    expect(r.categories.reduce((n, c) => n + c.score, 0)).toBe(r.score);
    expect(Object.values(ATS_WEIGHTS).reduce((a, b) => a + b, 0)).toBe(100);
  });

  it("contact: missing phone and profile link are suggested and cost points", () => {
    const resume = strong();
    resume.personal.phone = undefined;
    resume.personal.links = [];
    const r = scoreResume(resume);
    expect(r.categories.find((c) => c.key === "contact")!.score).toBe(8);
    expect(r.suggestions.map((s) => s.target)).toEqual(
      expect.arrayContaining([{ section: "personal", field: "phone" }, { section: "personal", field: "links" }]),
    );
  });

  it("bullets: weak verbs, no numbers and first person are flagged at the exact bullet", () => {
    const resume = strong();
    resume.experience[0]!.bullets = ["I worked on the backend of the payments reconciliation dashboard for the team."];
    const r = scoreResume(resume);
    const targets = r.suggestions.filter((s) => s.category === "bullets").map((s) => s.target);
    expect(targets).toEqual(expect.arrayContaining([{ section: "experience", itemId: "exp-1", field: "bullets", index: 0 }]));
    expect(r.suggestions.some((s) => s.message.includes('Drop "I"'))).toBe(true);
    expect(r.suggestions.some((s) => s.message.includes("action verb"))).toBe(true);
    expect(r.suggestions.some((s) => s.message.startsWith("Add at least 2 bullets"))).toBe(true);
  });

  it("placeholders count as numbers", () => {
    const resume = strong();
    resume.experience[0]!.bullets = ["Reduced report load time by [X]% by adding PostgreSQL indexes on hot queries.", BULLET()];
    expect(scoreResume(resume).suggestions.some((s) => s.message.startsWith("Add a number") && s.target.index === 0)).toBe(false);
  });

  it("consistency: end before start, duplicates and missing dates", () => {
    const resume = strong();
    resume.experience[0]!.dates = { start: "2025-07", end: "2025-05", current: false };
    resume.projects[0]!.bullets = [resume.experience[0]!.bullets[0]!];
    const r = scoreResume(resume);
    expect(r.suggestions.some((s) => s.message.includes("end date is before"))).toBe(true);
    expect(r.suggestions.some((s) => s.message.includes("repeats"))).toBe(true);
    const noDates = strong();
    noDates.experience[0]!.dates = undefined;
    expect(scoreResume(noDates).suggestions.some((s) => s.target.field === "dates")).toBe(true);
  });

  it("a buzzword summary is flagged", () => {
    expect(scoreResume(weak()).suggestions.some((s) => s.target.section === "summary" && s.message.includes("buzzwords"))).toBe(true);
  });

  it("an over-long resume loses length points", () => {
    const resume: Resume = strong();
    resume.projects = Array.from({ length: 10 }, (_, i) => ({
      ...resume.projects[0]!,
      id: `p${i}`,
      bullets: Array.from({ length: 6 }, () => "Built a feature end to end with tests, docs and a careful rollout to all users."),
    }));
    const r = scoreResume(resume);
    expect(r.categories.find((c) => c.key === "length")!.score).toBeLessThan(15);
    expect(r.suggestions.some((s) => s.message.includes("longer than one page"))).toBe(true);
  });

  it("every suggestion target points at a real section and item", () => {
    for (const resume of [strong(), weak()]) {
      for (const s of scoreResume(resume).suggestions) {
        if (s.target.section === "personal" || s.target.section === "summary" || !s.target.itemId) continue;
        const list = resume[s.target.section] as Array<{ id?: string }>;
        expect(list.some((item) => item.id === s.target.itemId), JSON.stringify(s.target)).toBe(true);
      }
    }
  });

  it("bands", () => {
    expect([atsBand(59), atsBand(60), atsBand(79), atsBand(80)]).toEqual(["needs_work", "good", "good", "strong"]);
  });
});

function BULLET() {
  return "Cut a slow report query from 4s to 300ms by adding PostgreSQL indexes.";
}

describe("rule ids, help and tip keys", () => {
  const weak = () => ResumeSchema.parse(weakSampleResume);

  it("every tip carries a known rule with help text", () => {
    for (const resume of [weak(), createEmptyResume({ fullName: "A B", email: "a@example.com" })]) {
      for (const tip of scoreResume(resume).suggestions) {
        expect(ATS_RULES).toContain(tip.rule);
        expect(ATS_RULE_HELP[tip.rule].length).toBeGreaterThan(20);
      }
    }
    expect(Object.keys(ATS_RULE_HELP).sort()).toEqual([...ATS_RULES].sort());
  });

  it("tip keys are stable across re-scores (unlike the numbered ids) and disappear when fixed", () => {
    const resume = weak();
    const before = scoreResume(resume).suggestions;
    const again = scoreResume(JSON.parse(JSON.stringify(resume)) as Resume).suggestions;
    expect(again.map(atsTipKey)).toEqual(before.map(atsTipKey));
    expect(new Set(before.map(atsTipKey)).size).toBe(before.length);

    const noPhone = { ...resume, personal: { ...resume.personal, phone: undefined } };
    const phoneTip = scoreResume(noPhone).suggestions.find((t) => t.rule === "contact-phone");
    expect(phoneTip).toBeDefined();
    expect(scoreResume(resume).suggestions.map(atsTipKey)).not.toContain(atsTipKey(phoneTip!));
  });
});
