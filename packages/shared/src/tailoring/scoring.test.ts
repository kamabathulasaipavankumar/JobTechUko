import { describe, expect, it } from "vitest";
import { sampleResume } from "../fixtures/sample-resume";
import { ResumeSchema, type Resume } from "../schemas/resume";
import type { JobExtraction } from "./job";
import { SCORE_VERSION, jobTerms, lowMatch, lowMatchMessage, matchJob } from "./match";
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
    const { scorable, alsoMentioned, duties } = jobTerms(VODAFONE);
    expect(alsoMentioned).toEqual(["full stack", "Agile Delivery Team", "security", "debugging", "profiling", "performance tuning", "governance", "standards", "best practices", "DevSecOps COE"]);
    expect(duties).toEqual(["CI/CD migrations"]);
    expect(scorable.map((t) => t.term)).toEqual([
      "JavaScript", "React JS", "Node JS", "TypeScript", "Azure DevOps", "CI/CD", "microservices",
      "GitHub Enterprise",
    ]);

    const m = matchJob(frontendResume(), VODAFONE);
    const credit = Object.fromEntries(m.terms.map((t) => [t.term, t.credit]));
    expect(credit).toMatchObject({ "React JS": 1, "Node JS": 1, JavaScript: 1, TypeScript: 1, "Azure DevOps": 0, "CI/CD": 0 });
    expect(m.generic.map((g) => g.term)).toContain("security");
    expect(m.education).toEqual({ term: "B.Tech / BCA / M.Tech", met: true });
    // Four of seven required skills and no optional skills: 12 / 22.
    expect(m.score).toBe(55);
  });

  it("a degree requirement is met by any alternative; \"a bachelor's degree\" by any UG/PG degree", () => {
    const resume = frontendResume();
    const ex = (niceToHave: string[]): JobExtraction => ({ ...VODAFONE, keywords: [], niceToHave });
    const degreeOf = (list: string[]) => matchJob(resume, ex(list)).education;
    expect(degreeOf(["MCA", "B.Tech"])).toMatchObject({ term: "MCA / B.Tech", met: true });
    expect(degreeOf(["MCA", "BCA"])).toMatchObject({ met: false });
    expect(degreeOf(["Bachelor's degree in Computer Science"])).toMatchObject({ met: true });
    expect(matchJob(resume, ex(["Bachelor of Technology"])).education?.met).toBe(true);
  });

  it("generic: only when every word is a process word; concrete skills stay scored", () => {
    for (const t of ["security", "best practices", "Agile Delivery Team", "performance tuning", "coding standards", "SDLC"]) expect(isGenericTerm(t), t).toBe(true);
    for (const t of ["CI/CD migrations", "Azure DevOps", "unit testing", "system design", "Scrum Master", "Spring Security"]) expect(isGenericTerm(t), t).toBe(false);
  });
});

describe("scoring v5: business words unscored; low match", () => {
  const job = (mustHave: string[], keywords: string[] = []): JobExtraction => ({
    isJobDescription: true,
    role: "Content Engineer",
    company: null,
    seniority: "fresher",
    mustHave,
    keywords,
    niceToHave: [],
    responsibilities: [],
  });

  it("content planning, asset management, AI-driven workflows and scalable services aren't scored", () => {
    for (const term of ["content planning", "asset management", "AI-driven workflows", "scalable services", "business strategy"]) {
      expect(isGenericTerm(term), term).toBe(true);
    }
    for (const term of ["US stakeholders", "distributed delivery teams", "Customer self-service portals", "global clients"]) {
      expect(isGenericTerm(term), term).toBe(true);
    }
    for (const term of ["RESTful services", "web services", "content writing", "AWS", "digital marketing", "customer support tools", "Remote Config"]) {
      expect(isGenericTerm(term), term).toBe(false);
    }
    const { alsoMentioned, scorable, duties } = jobTerms(job(["React", "content planning", "AI-driven workflows"], ["asset management", "scalable services"]));
    expect(alsoMentioned).toEqual(["content planning", "AI-driven workflows", "asset management"]);
    expect(duties).toEqual(["scalable services"]);
    expect(scorable.map((t) => t.term)).toEqual(["React"]);
  });

  it("job duties aren't scored and get no I know this: L3 support, 24x7 on-call, P1/P2 incidents, backend REST services", () => {
    const duties = ["L3 support", "24x7 on-call", "P1/P2 incidents", "backend REST services", "24/7 on-call support", "L2/L3 production support"];
    for (const term of duties) expect(isGenericTerm(term), term).toBe(true);
    // The skills next to them stay scored.
    for (const term of ["REST APIs", "REST", "RESTful services", "Java 7", "incident.io", "backend development", "Node.js"]) {
      expect(isGenericTerm(term), term).toBe(false);
    }
    const { duties: hints, scorable } = jobTerms(job(["REST APIs", "L3 support", "P1/P2 incidents"], ["24x7 on-call", "backend REST services"]));
    expect(hints).toEqual(["L3 support", "P1/P2 incidents", "24x7 on-call", "backend REST services"]);
    expect(scorable.map((t) => t.term)).toEqual(["REST APIs"]);
  });

  it("says Low match when under 40% of the must-haves are in the resume, naming the first three missing", () => {
    const resume = frontendResume();
    const low = lowMatch(matchJob(resume, job(["Figma", "React", "Adobe XD", "Photoshop", "Illustrator"])));
    expect(low).toEqual({ missing: ["Figma", "Adobe XD", "Photoshop"], coverage: 0.2 });
    expect(lowMatchMessage(low!.missing)).toBe(
      "Low match: this job's must-haves (Figma, Adobe XD and Photoshop) aren't in your resume. Tailoring can only reword what you have.",
    );
    // 2 of 5 = 40%: not low.
    expect(lowMatch(matchJob(resume, job(["Figma", "React", "TypeScript", "Photoshop", "Illustrator"])))).toBeNull();
    // No must-haves: nothing to say.
    expect(lowMatch(matchJob(resume, job([], ["Figma", "Sketch", "Canva"])))).toBeNull();
  });
});
