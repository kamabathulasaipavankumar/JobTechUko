import { describe, expect, it } from "vitest";
import { sampleResume } from "../fixtures/sample-resume";
import { ResumeSchema } from "../schemas/resume";
import { checkNeverInvent, corpusSupportsTerm, resumeCorpus } from "./never-invent";
import type { TextEditCore } from "./schema";

// A synthetic frontend fresher whose skills are spelled "HTML5" and "CSS3".
const resume = ResumeSchema.parse({
  ...sampleResume,
  experience: [],
  certifications: [],
  summary: "Final-year B.Tech student who builds web apps with React and JavaScript.",
  skills: [{ id: "sk-1", category: "Frontend", skills: ["React", "JavaScript", "HTML5", "CSS3", "REST APIs"] }],
  projects: [{ id: "p1", name: "Example Portal", techStack: ["React", "React Testing Library"], bullets: ["Built the portal UI in React."] }],
});
const corpus = resumeCorpus(resume);

const summary = (after: string): TextEditCore => ({
  op: "replace",
  target: { section: "summary", field: "summary" },
  before: resume.summary!,
  after,
  reason: "r",
});

describe("never-invent reads terms like the job matcher", () => {
  it("'HTML/CSS' is supported by 'HTML5, CSS3' (alternatives and aliases)", () => {
    const result = checkNeverInvent(resume, summary("Final-year B.Tech student building responsive web apps using React, JavaScript, HTML/CSS and REST APIs."));
    expect(result).toEqual({ ok: true });
    expect(corpusSupportsTerm(corpus, "HTML/CSS")).toBe(true);
    expect(corpusSupportsTerm(corpus, "ReactJS")).toBe(true);
  });

  it("every alternative must be there; non-equivalents never count", () => {
    expect(corpusSupportsTerm(corpus, "HTML/SCSS")).toBe(false);
    expect(corpusSupportsTerm(corpus, "Java")).toBe(false); // JavaScript isn't Java
    const java = checkNeverInvent(resume, summary("Final-year B.Tech student building web apps with React, Java and HTML/CSS."));
    expect(java).toMatchObject({ ok: false, found: ["Java"] });
  });

  it("a new skills entry is accepted under another spelling of a resume skill", () => {
    const add: TextEditCore = { op: "add", target: { section: "skills", itemId: "sk-1", field: "skills" }, after: "HTML", reason: "r" };
    expect(checkNeverInvent(resume, add)).toEqual({ ok: true });
    expect(checkNeverInvent(resume, { ...add, after: "TypeScript" })).toMatchObject({ ok: false });
  });
});
