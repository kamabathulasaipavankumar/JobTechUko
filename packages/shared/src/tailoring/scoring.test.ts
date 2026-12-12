import { describe, expect, it } from "vitest";
import { sampleResume } from "../fixtures/sample-resume";
import { ResumeSchema, type Resume } from "../schemas/resume";
import type { JobExtraction } from "./job";
import { SCORE_VERSION, jobTerms, matchJob } from "./match";
import { isGenericTerm } from "./terms";

/** The extracted terms of a real JD (Vodafone, Dec 2026; terms only, no JD text). */
const VODAFONE: JobExtraction = {
  isJobDescription: true,
  role: null,
  company: null,
  seniority: "mid",
  mustHave: ["JavaScript", "React JS", "Node JS", "TypeScript", "Azure DevOps", "CI/CD", "microservices"],
  keywords: ["full stack", "Agile Delivery Team", "security", "debugging", "profiling", "performance tuning", "governance", "standards", "best practices", "CI/CD migrations"],
  niceToHave: ["B.Tech", "BCA", "M.Tech", "GitHub Enterprise", "DevSecOps COE"],
  responsibilities: [],
};

/** A fictional frontend fresher: React, Node.js, JavaScript, TypeScript, HTML, CSS, Git; B.Tech. */
function frontendResume(): Resume {
  const base = ResumeSchema.parse(sampleResume);
  return {
    ...base,
    personal: { ...base.personal, headline: "Final-year B.Tech CSE student · Aspiring frontend developer" },
    skills: [
      { id: "sk-1", category: "Languages", skills: ["JavaScript", "TypeScript", "HTML", "CSS"] },
      { id: "sk-2", category: "Frameworks & Tools", skills: ["React", "Node.js", "Git"] },
    ],
  };
}

describe("scoring v3: generic words unscored, degree alternatives one term", () => {
  it("the Vodafone extraction: React JS / Node JS matched, generic words apart, degrees one term", () => {
    expect(SCORE_VERSION).toBeGreaterThanOrEqual(3);
    const { scorable, generic } = jobTerms(VODAFONE);
    expect(generic).toEqual(["full stack", "Agile Delivery Team", "security", "debugging", "profiling", "performance tuning", "governance", "standards", "best practices"]);
    expect(scorable.map((t) => t.term)).toEqual([
      "JavaScript", "React JS", "Node JS", "TypeScript", "Azure DevOps", "CI/CD", "microservices",
      "CI/CD migrations", "B.Tech / BCA / M.Tech", "GitHub Enterprise", "DevSecOps COE",
    ]);

    const m = matchJob(frontendResume(), VODAFONE);
    const credit = Object.fromEntries(m.terms.map((t) => [t.term, t.credit]));
    expect(credit).toMatchObject({ "React JS": 1, "Node JS": 1, JavaScript: 1, TypeScript: 1, "B.Tech / BCA / M.Tech": 1, "Azure DevOps": 0, "CI/CD": 0 });
    expect(m.generic.map((g) => g.term)).toContain("security");
    // must-have 3 x 7 = 21 (4 met), keyword 2 x 1 (missing), nice-to-have 1 x 3 (degree met):
    // (12 + 1) / (21 + 2 + 3) = 50.
    expect(m.score).toBe(50);
  });

  it("a degree requirement is met by any alternative; \"a bachelor's degree\" by any UG/PG degree", () => {
    const resume = frontendResume();
    const ex = (niceToHave: string[]): JobExtraction => ({ ...VODAFONE, keywords: [], niceToHave });
    const degreeOf = (list: string[]) => matchJob(resume, ex(list)).terms.find((t) => t.key === "degree");
    expect(degreeOf(["MCA", "B.Tech"])).toMatchObject({ term: "MCA / B.Tech", credit: 1 });
    expect(degreeOf(["MCA", "BCA"])).toMatchObject({ credit: 0 });
    expect(degreeOf(["Bachelor's degree in Computer Science"])).toMatchObject({ credit: 1 });
    expect(matchJob(resume, ex(["Bachelor of Technology"])).terms.find((t) => t.key === "degree")?.credit).toBe(1);
  });

  it("generic: only when every word is a process word; concrete skills stay scored", () => {
    for (const t of ["security", "best practices", "Agile Delivery Team", "performance tuning", "coding standards", "SDLC"]) expect(isGenericTerm(t), t).toBe(true);
    for (const t of ["CI/CD migrations", "Azure DevOps", "unit testing", "system design", "Scrum Master", "Spring Security"]) expect(isGenericTerm(t), t).toBe(false);
  });
});
