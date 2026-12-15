import { describe, expect, it } from "vitest";
import { sampleResume } from "../fixtures/sample-resume";
import { ResumeSchema } from "../schemas/resume";
import { classifyJobTerm, looksLikeToolName } from "./classify";
import { jdSkillsNotInResume } from "./filter";
import type { JobExtraction } from "./job";
import { isJobSkill, matchJob } from "./match";

const duties = ["mentor junior engineers", "architecture discussions", "root cause analysis", "technical design documents", "system reliability", "scalable APIs"];
const context = ["Founding Engineer", "software development experience", "connected vehicles", "enterprise data platforms"];
const skills = ["Express.js", "PostgreSQL", "GitHub Copilot", "Claude"];
const job: JobExtraction = {
  isJobDescription: true, role: "Founding Engineer", company: null, seniority: "unspecified",
  mustHave: [...duties, ...context, ...skills], niceToHave: [], keywords: [], responsibilities: ["Mentor junior engineers"],
};

describe("skill-only matching", () => {
  it.each([
    ...duties.map((term) => [term, "duty"] as const),
    ...skills.map((term) => [term, "skill"] as const),
    ["Founding Engineer", "title"],
    ["software development experience", "years"],
    ["3+ years of software development experience", "years"],
    ["connected vehicles", "domain"],
    ["enterprise data platforms", "domain"],
  ] as const)("classifies %s as %s", (term, kind) => {
    expect(classifyJobTerm(term)).toBe(kind);
    expect(isJobSkill(job, { term })).toBe(kind === "skill");
  });

  it.each(["mustHave", "niceToHave", "keywords"] as const)("prevents score inflation from %s", (group) => {
    const resume = ResumeSchema.parse(sampleResume);
    const extraction = { ...job, mustHave: skills, [group]: [...skills, ...duties, ...context] };
    const before = matchJob(resume, extraction);
    expect(before.terms.map((t) => t.term)).toEqual(skills);
    expect(before.duties).toEqual(duties);
    expect(before.experienceHints).toEqual(["software development experience"]);
    resume.skills[0]!.skills.push(...duties, ...context);
    expect(matchJob(resume, extraction).score).toBe(before.score);
  });

  it("still blocks AI from introducing unscored job duties into the resume", () => {
    expect(jdSkillsNotInResume(ResumeSchema.parse(sampleResume), "Mentor junior engineers", job))
      .toContain("mentor junior engineers");
  });

  it("checks actual years and accepts only individual skill alternatives for this job", () => {
    const extraction = { ...job, mustHave: ["3 years of software development experience", "React / Angular", "Java / Founding Engineer"] };
    const result = matchJob(ResumeSchema.parse(sampleResume), extraction);
    expect(result.experience[0]?.minYears).toBe(3);
    expect(result.terms.map((t) => t.term)).toEqual(["React / Angular"]);
    expect(isJobSkill(extraction, { term: "React", jobTerm: "React / Angular" })).toBe(true);
    expect(isJobSkill(extraction, { term: "React", jobTerm: "Founding Engineer" })).toBe(false);
    expect(isJobSkill(extraction, { term: "Claude" })).toBe(false);
  });
});

describe("terms the lists don't know", () => {
  const tools = [
    "Storyblok", "Konva", "Zustand", "Turborepo", "Supabase", "Playwright", "Kafka", "Terraform", "Figma", "Tableau",
    "Power BI", "Tally ERP", "SAP FICO", "AutoCAD", "SolidWorks", "MATLAB", "Advanced Excel", "GST filing", "Canva", "Selenium",
  ];
  it.each(tools)("%s is a scored skill", (term) => {
    expect(classifyJobTerm(term)).toBe("skill");
  });

  it.each([
    ["work in a fast-paced environment", "duty"],
    ["collaborate with cross-functional teams", "duty"],
    ["Founding Engineer", "title"],
    ["3+ years of experience", "years"],
    ["fintech", "domain"],
  ] as const)("%s is not a skill (%s)", (term, kind) => {
    expect(classifyJobTerm(term)).toBe(kind);
  });

  it("only product-shaped names: never phrases, places, or title-case generic words", () => {
    for (const term of ["Strapi CMS", "Next.js", "Web3", "PowerShell", "Jira"]) expect(looksLikeToolName(term), term).toBe(true);
    for (const term of ["Bengaluru", "Hyderabad, India", "Remote", "Customer Focus", "Fast Paced Environment", "work with designers", "fast learner", "DevSecOps COE", "Platform Team"]) {
      expect(looksLikeToolName(term), term).toBe(false);
    }
    for (const term of ["US stakeholders", "L3 support", "P1/P2 incidents", "Agile", "Communication", "Bengaluru"]) {
      expect(classifyJobTerm(term), term).not.toBe("skill");
    }
  });

  it("an unknown tool scores and gets I know this; the phrases around it don't", () => {
    const extraction: JobExtraction = {
      ...job,
      mustHave: ["Storyblok", "Zustand", "Tally ERP", "collaborate with cross-functional teams"],
      keywords: ["GST filing", "fintech"],
      niceToHave: ["Konva"],
    };
    const result = matchJob(ResumeSchema.parse(sampleResume), extraction);
    expect(result.terms.map((t) => t.term)).toEqual(["Storyblok", "Zustand", "Tally ERP", "GST filing", "Konva"]);
    expect(result.terms.every((t) => t.credit === 0)).toBe(true);
    expect(isJobSkill(extraction, { term: "Storyblok" })).toBe(true);
    expect(isJobSkill(extraction, { term: "collaborate with cross-functional teams" })).toBe(false);
  });
});
