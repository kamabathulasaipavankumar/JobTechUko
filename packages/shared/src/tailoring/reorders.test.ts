import { describe, expect, it } from "vitest";
import { sampleResume } from "../fixtures/sample-resume";
import { ResumeSchema, type Resume } from "../schemas/resume";
import type { JobExtraction } from "./job";
import { isPeopleBullet, tailoringReorders } from "./reorders";

const jd = (mustHave: string[], keywords: string[] = []): JobExtraction => ({
  isJobDescription: true,
  role: "Frontend Developer",
  company: "Example Tech",
  seniority: "fresher",
  mustHave,
  keywords,
  niceToHave: [],
  responsibilities: [],
});

describe("reorders: people bullets and honest reasons", () => {
  const withBullets = (bullets: string[]): Resume => {
    const base = ResumeSchema.parse(sampleResume);
    return { ...base, experience: [{ ...base.experience[0]!, bullets }], projects: [] };
  };
  const job = jd(["React", "TypeScript", "REST APIs"], ["Git", "mentoring", "code reviews"]);

  it("recognises people and process bullets, not technical ones", () => {
    for (const b of ["Mentored 3 juniors on React", "Coordinated sprint planning", "Organised a hackathon", "Ran weekly code reviews", "Led a team of 4"]) {
      expect(isPeopleBullet(b), b).toBe(true);
    }
    for (const b of ["Ran load tests with JMeter", "Trained a CNN model", "Managed app state with Redux", "Built REST APIs"]) {
      expect(isPeopleBullet(b), b).toBe(false);
    }
  });

  it("never moves a Mentored bullet above one with more must-haves", () => {
    const keywordsJob = jd(["React", "TypeScript", "REST APIs"], ["Git", "Jest", "Redux"]);
    // Mentoring: Git + Jest + Redux = 6, no must-have. First bullet: TypeScript = 3, one must-have. By weight it would move.
    const blocked = withBullets(["Built billing screens in TypeScript", "Mentored 2 interns on Git, Jest and Redux"]);
    expect(tailoringReorders(blocked, keywordsJob).some((c) => c.target.field === "bullets")).toBe(false);
    // The same bullet without the mentoring moves (the rule is about people bullets only).
    const technical = withBullets(["Built billing screens in TypeScript", "Tested Redux reducers with Jest and Git hooks"]);
    expect(tailoringReorders(technical, keywordsJob).some((c) => c.target.field === "bullets")).toBe(true);
    // A people bullet with MORE must-haves than the ones above it may still move.
    const more = withBullets(["Wrote release notes", "Mentored 2 interns on React and TypeScript"]);
    expect(tailoringReorders(more, keywordsJob).some((c) => c.target.field === "bullets")).toBe(true);
  });

  it("the reason names only words the moved bullet really has, as it writes them", () => {
    const resume = withBullets(["Wrote release notes", "Built ReactJS screens with TypeScript"]);
    const card = tailoringReorders(resume, job).find((c) => c.target.field === "bullets");
    expect(card?.reason).toBe("Puts your ReactJS work first: this job asks for ReactJS and TypeScript.");
  });
});
