import { describe, expect, it } from "vitest";
import { scoreResume } from "../ats/score";
import { sampleResume } from "../fixtures/sample-resume";
import { weakSampleResume } from "../fixtures/weak-sample-resume";
import { createEmptyResume } from "../resume-factory";
import { ResumeSchema, type Resume, type ResumeInput } from "../schemas/resume";
import { STRENGTH_MAX, scoreStrength, strengthBand } from "./score";

const parse = (input: ResumeInput) => ResumeSchema.parse(input);
const strong = () => parse(sampleResume);
const edu = (r: Resume, education: ResumeInput["education"]) => parse({ ...r, education });
const levels = (r: Resume) => scoreStrength(r).parts.education.score;

describe("scoreStrength", () => {
  it("parts use the published weights, which add up to 100", () => {
    expect(Object.values(STRENGTH_MAX).reduce((a, b) => a + b, 0)).toBe(100);
    const r = scoreStrength(strong());
    for (const [key, part] of Object.entries(r.parts)) expect(part.max).toBe(STRENGTH_MAX[key as keyof typeof STRENGTH_MAX]);
    expect(r.score).toBe(Object.values(r.parts).reduce((n, p) => n + p.score, 0));
  });

  it("the strong sample is Strong, the weak one clearly lower, an empty one low", () => {
    const s = scoreStrength(strong());
    expect(s.band).toBe("strong");
    const weak = scoreStrength(parse(weakSampleResume));
    expect(weak.band).not.toBe("strong");
    expect(s.score - weak.score).toBeGreaterThanOrEqual(20);
    expect(weak.hints[0]!.id).toBe("ats"); // its bullets are the problem
    const empty = scoreStrength(createEmptyResume({ fullName: "Asha Rao", email: "asha@example.com" }));
    expect(empty.score).toBeLessThan(20);
    expect(empty.band).toBe("needs_work");
    expect(empty.hints.length).toBeGreaterThan(3);
  });

  it("ATS quality is the rule-based score × 0.2", () => {
    const r = strong();
    expect(scoreStrength(r).parts.ats.score).toBe(Math.round(scoreResume(r).score * 0.2));
  });

  it("a diploma with marks earns the Class XII points", () => {
    const base = strong();
    const without = edu(base, [base.education[0]!]);
    expect(scoreStrength(without).hints.map((h) => h.id)).toContain("class-12");
    const withDiploma = edu(base, [
      base.education[0]!,
      { id: "dip", level: "diploma", institution: "Example Polytechnic", degree: "Diploma", score: { type: "percentage", value: 81 } },
    ]);
    expect(levels(withDiploma) - levels(without)).toBe(3);
    expect(scoreStrength(withDiploma).hints.map((h) => h.id)).not.toContain("class-12");
  });

  it("PG together with UG earns the Class X and XII points without them", () => {
    const base = strong();
    const ug = { id: "ug", level: "undergraduate" as const, institution: "Example College", degree: "B.Sc", score: { type: "cgpa" as const, value: 8 } };
    const pg = { id: "pg", level: "postgraduate" as const, institution: "Example University", degree: "M.Sc", score: { type: "cgpa" as const, value: 8.4 } };
    expect(levels(edu(base, [pg, ug]))).toBe(STRENGTH_MAX.education);
    // PG alone (or UG alone) doesn't.
    expect(levels(edu(base, [pg]))).toBe(STRENGTH_MAX.education - 6);
    expect(levels(edu(base, [ug]))).toBe(STRENGTH_MAX.education - 6);
  });

  it("Class X/XII entries count only with marks", () => {
    const base = strong();
    const ug = base.education[0]!;
    const noMarks = edu(base, [ug, { id: "x", level: "class_10", institution: "Example School" }]);
    const marks = edu(base, [ug, { id: "x", level: "class_10", institution: "Example School", score: { type: "percentage", value: 90 } }]);
    expect(levels(marks) - levels(noMarks)).toBe(3);
  });

  it("a resume without an internship can still be Strong (certification + position of responsibility)", () => {
    const base = strong();
    const noInternship = parse({
      ...base,
      experience: [],
      education: [...base.education, { id: "x", level: "class_10", institution: "Example School", score: { type: "percentage", value: 91 } }],
      projects: [...base.projects, { id: "p2", name: "Expense Splitter", bullets: ["Built a bill-splitting app in React."] }],
    });
    const r = scoreStrength(noInternship);
    expect(r.parts.proof.score).toBe(STRENGTH_MAX.proof);
    expect(r.band).toBe("strong");
    // Never suggests an internship, which the student may not have.
    expect(r.hints.some((h) => /internship/i.test(h.text))).toBe(false);
  });

  it("without experience, a certification is 10 and an achievement 5", () => {
    const base = parse({ ...strong(), experience: [], certifications: [], positionsOfResponsibility: [] });
    const r = scoreStrength(base);
    expect(r.parts.proof.score).toBe(0);
    expect(r.hints.find((h) => h.id === "certification")?.points).toBe(10);
    expect(r.hints.find((h) => h.id === "highlight")?.points).toBe(5);
  });

  it("placeholders cost 5 each (at most 15) and cap the band at Good", () => {
    const base = strong();
    const clean = scoreStrength(base);
    const one = parse({ ...base, summary: `${base.summary} Built tools used by [N] students.` });
    const r1 = scoreStrength(one);
    expect(r1.placeholders).toBe(1);
    expect(r1.penalty).toBe(5);
    expect(r1.band).toBe("good");
    expect(strengthBand(r1.score)).not.toBe("needs_work");
    const many = parse({
      ...base,
      summary: `${base.summary} [N] [N] [N] [N]`,
    });
    const r4 = scoreStrength(many);
    expect(r4.penalty).toBe(15);
    expect(clean.score - scoreStrength(many).score).toBeGreaterThanOrEqual(15);
  });

  it("hints are ordered by points gained", () => {
    const r = scoreStrength(createEmptyResume({ fullName: "Asha Rao", email: "asha@example.com" }));
    const points = r.hints.map((h) => h.points);
    expect(points).toEqual([...points].sort((a, b) => b - a));
    expect(r.hints[0]!.id).toBe("degree");
    // An empty resume isn't told to fix ATS tips before it has content.
    expect(r.hints.map((h) => h.id)).not.toContain("ats");
  });

  it("bands: 80+ Strong, 60–79 Good, under 60 Needs work", () => {
    expect(strengthBand(80)).toBe("strong");
    expect(strengthBand(79)).toBe("good");
    expect(strengthBand(60)).toBe("good");
    expect(strengthBand(59)).toBe("needs_work");
  });
});
