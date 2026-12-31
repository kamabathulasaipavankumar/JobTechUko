import { describe, expect, it } from "vitest";
import { postFilterAnalysis } from "../ai/suggestion-filter";
import type { AnalysisSuggestion } from "../ai/analysis";
import { emptyInvalidTargetCounts } from "./diagnose";
import { sampleResume } from "../fixtures/sample-resume";
import { ResumeSchema, type Resume } from "../schemas/resume";
import { jobReason, postFilterTailoring } from "../tailoring/filter";
import { tailoringReorders } from "../tailoring/reorders";
import type { JobExtraction } from "../tailoring/job";
import { checkNeverDrop, protectedTerms } from "./never-drop";

/** A fictional bullet: the rewrite dropped Fabric and Three.js, still listed in the tech stack. */
const BEFORE = "Developed a whiteboard app with React, Fabric and Three.js featuring sticky notes, freehand drawing and live cursor sync.";
const DROPPED = "Built a whiteboard app using React, delivering interactive sticky notes, freehand drawing and live sync.";
const KEPT = "Built a whiteboard app with React, Fabric and Three.js featuring sticky notes, freehand drawing and live cursor sync.";

function withEditor(): Resume {
  const base = ResumeSchema.parse(sampleResume);
  const p = base.projects[0]!;
  return { ...base, projects: [{ ...p, techStack: ["React", "Fabric", "Three.js"], bullets: [BEFORE, ...p.bullets.slice(1)] }, ...base.projects.slice(1)] };
}
const suggestion = (resume: Resume, after: string): Extract<AnalysisSuggestion, { op: "replace" }> => ({
  op: "replace",
  target: { section: "projects", itemId: resume.projects[0]!.id, field: "bullets", index: 0 },
  before: BEFORE,
  after,
  reason: "Names the React work this job asks for.",
});
const wire = () => ({ discarded: emptyInvalidTargetCounts(), addedItems: 0, overLimit: 0 });
const extraction: JobExtraction = {
  isJobDescription: true,
  role: "Frontend Developer",
  company: "Example Tech",
  seniority: "fresher",
  mustHave: ["React", "JavaScript", "HTML"],
  niceToHave: [],
  responsibilities: [],
  keywords: ["CSS"],
};

describe("never-drop: a rewrite keeps every tool in its own text", () => {
  it("rejects dropping Fabric and Three.js even though the tech stack still lists them", () => {
    const resume = withEditor();
    expect(checkNeverDrop(resume, suggestion(resume, DROPPED))).toEqual({ ok: false, dropped: ["fabric", "three.js"] });
    expect(checkNeverDrop(resume, suggestion(resume, KEPT))).toEqual({ ok: true });
  });

  it("analysis and tailoring filters both drop it as neverDrop", () => {
    const resume = withEditor();
    const analysis = postFilterAnalysis(resume, [suggestion(resume, DROPPED)], wire());
    expect(analysis.suggestions).toEqual([]);
    expect(analysis.dropReasons.neverDrop).toBe(1);
    const tailoring = postFilterTailoring(resume, [suggestion(resume, DROPPED)], wire(), extraction);
    expect(tailoring.suggestions).toEqual([]);
    expect(tailoring.dropReasons.neverDrop).toBe(1);
  });

  it("finds dotted and symbol tech names: Three.js, Next.js, Node.js, C#, C++, .NET, Fabric", () => {
    const resume = ResumeSchema.parse(sampleResume);
    expect(protectedTerms("Wrote C++, C# and .NET services, a Next.js and Node.js app, and drew shapes in Fabric and Three.js", resume).terms).toEqual(
      expect.arrayContaining(["c++", "c#", ".net", "next.js", "node.js", "fabric", "three.js"]),
    );
  });

  it("another spelling of the same tool counts as kept (alias-aware), for analysis too", () => {
    const resume = withEditor();
    const before = "Built the UI in ReactJS with Node.js.";
    const r = { ...resume, projects: [{ ...resume.projects[0]!, bullets: [before, ...resume.projects[0]!.bullets.slice(1)] }, ...resume.projects.slice(1)] };
    const edit = { ...suggestion(r, "Built the UI in React with Node.js."), before };
    expect(checkNeverDrop(r, edit)).toEqual({ ok: true });
    expect(checkNeverDrop(r, { ...edit, after: "Built the UI in React." })).toEqual({ ok: false, dropped: ["node.js"] });
  });
});

describe("tailoring reasons: capitalised, naming what the job asks for", () => {
  it("jobReason keeps a reason that names a JD term, and fronts one that doesn't with the terms its text uses", () => {
    expect(jobReason("uses the job's word, React, for this.", KEPT, extraction)).toBe("Uses the job's word, React, for this.");
    expect(jobReason("clearer wording for recruiters.", KEPT, extraction)).toBe("The job asks for React. Clearer wording for recruiters.");
    expect(jobReason("puts the role first.", "Aspiring Frontend Developer", extraction)).toBe("The job is Frontend Developer. Puts the role first.");
    expect(jobReason("shorter.", "Wrote unit tests.", extraction)).toBe("Shorter.");
  });

  it("the tailoring filter applies it to every kept proposal", () => {
    const resume = withEditor();
    const out = postFilterTailoring(resume, [{ ...suggestion(resume, KEPT), reason: "stronger verb." }], wire(), extraction);
    expect(out.suggestions.map((s) => s.reason)).toEqual(["The job asks for React. Stronger verb."]);
  });

  it("reorder reasons name the matching terms", () => {
    const resume = withEditor();
    const p = resume.projects[0]!;
    const r = { ...resume, projects: [{ ...p, bullets: ["Wrote docs for the team.", BEFORE] }, ...resume.projects.slice(1)] };
    const bullets = tailoringReorders(r, extraction).find((s) => s.target.section === "projects" && s.target.field === "bullets");
    expect(bullets?.reason).toMatch(/^Puts your React [a-z ]+ first: this job asks for React\.$/);
  });
});
