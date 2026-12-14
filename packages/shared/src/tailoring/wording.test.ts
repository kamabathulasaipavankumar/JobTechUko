import { describe, expect, it } from "vitest";
import { applyResumeEdits, editStatus, invertEdit } from "../edits/apply";
import { diagnoseEdit, emptyInvalidTargetCounts } from "../edits/diagnose";
import { isSameSkillSpelling } from "../edits/rename";
import { ResumeEditSchema, type ResumeEdit } from "../edits/schema";
import { sampleResume } from "../fixtures/sample-resume";
import { ResumeSchema, type Resume } from "../schemas/resume";
import { buildTailored } from "./accept";
import type { JobExtraction } from "./job";
import { matchJob } from "./match";
import { tailoringReorders } from "./reorders";
import { tailoringWording } from "./wording";

const withSkills = (groups: Array<{ category: string; skills: string[] }>): Resume =>
  ResumeSchema.parse({ ...sampleResume, skills: groups.map((g, i) => ({ id: `sk${i}`, ...g })) });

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

const resume = () =>
  withSkills([
    { category: "Languages", skills: ["Java", "JavaScript", "SQL", "HTML", "CSS"] },
    { category: "Frameworks", skills: ["ReactJS", "Node", "Express"] },
  ]);

describe("same-skill spellings", () => {
  it("renames only two spellings of one skill", () => {
    expect(isSameSkillSpelling("HTML", "HTML5")).toBe(true);
    expect(isSameSkillSpelling("CSS", "CSS3")).toBe(true);
    expect(isSameSkillSpelling("ReactJS", "React")).toBe(true);
    expect(isSameSkillSpelling("Node", "Node.js")).toBe(true);
    expect(isSameSkillSpelling("Java", "JavaScript")).toBe(false);
    expect(isSameSkillSpelling("SQL", "MySQL")).toBe(false);
    expect(isSameSkillSpelling("Excel", "Advanced Excel")).toBe(false);
    expect(isSameSkillSpelling("CI/CD", "Continuous Integration")).toBe(false);
    expect(isSameSkillSpelling("HTML", "html")).toBe(false); // same text
  });
});

describe("Use the job's wording", () => {
  it("one Skills card with every rename, never for a different skill", () => {
    const cards = tailoringWording(resume(), jd(["HTML5", "CSS3", "React", "Node.js", "JavaScript", "MySQL"], ["Java"]));
    expect(cards).toHaveLength(1);
    const card = cards[0]!;
    expect(card.op).toBe("rename");
    if (card.op !== "rename") throw new Error("rename");
    expect(card.before).toEqual(["HTML", "CSS", "ReactJS", "Node"]);
    expect(card.after).toEqual(["HTML5", "CSS3", "React", "Node.js"]);
    expect(card.reason).toContain("HTML → HTML5");
    expect(ResumeEditSchema.safeParse(card).success).toBe(true);
  });

  it("splits slash terms and skips skills already written the job's way", () => {
    const cards = tailoringWording(resume(), jd(["HTML5/CSS3", "ReactJS"]));
    expect(cards[0]).toMatchObject({ before: ["HTML", "CSS"], after: ["HTML5", "CSS3"] });
    expect(tailoringWording(withSkills([{ category: "Web", skills: ["HTML5", "Java"] }]), jd(["HTML5", "JavaScript", "MySQL"]))).toEqual([]);
  });

  it("keeps the resume's capitals when the JD writes the name in lowercase", () => {
    expect(tailoringWording(resume(), jd(["react"]))).toEqual([]);
  });

  it("applies, undoes, reports its status and never changes the match score", () => {
    const base = resume();
    const card = tailoringWording(base, jd(["HTML5", "React"]))[0]! as ResumeEdit;
    expect(diagnoseEdit(base, card)).toBeNull();
    expect(editStatus(base, card)).toBe("pending");
    const applied = applyResumeEdits(base, [card]);
    if (!applied.ok) throw new Error("apply");
    expect(applied.resume.skills.map((g) => g.skills)).toEqual([
      ["Java", "JavaScript", "SQL", "HTML5", "CSS"],
      ["React", "Node", "Express"],
    ]);
    expect(editStatus(applied.resume, card)).toBe("applied");
    expect(diagnoseEdit(applied.resume, card)).toBe("alreadyApplied");
    const undone = applyResumeEdits(applied.resume, [invertEdit(card)]);
    expect(undone.ok && undone.resume.skills).toEqual(base.skills);
    const job = jd(["HTML5", "React"]);
    expect(matchJob(applied.resume, job).score).toBe(matchJob(base, job).score);
  });

  it("refuses a rename between different skills or of a skill that isn't there", () => {
    const base = resume();
    const bad = { id: "x", op: "rename", target: { section: "skills", field: "skills" }, before: ["Java"], after: ["JavaScript"], reason: "r" } as ResumeEdit;
    expect(applyResumeEdits(base, [bad]).ok).toBe(false);
    expect(diagnoseEdit(base, bad)).toBe("invalidShape");
    const gone = { ...bad, before: ["Vue"], after: ["Vue.js"] } as ResumeEdit;
    expect(diagnoseEdit(base, gone)).toBe("beforeMismatch");
    const item = { ...bad, target: { section: "skills", itemId: "sk0", field: "skills" }, before: ["HTML"], after: ["HTML5"] } as ResumeEdit;
    expect(applyResumeEdits(base, [item]).ok).toBe(false);
  });

  it("applies after an accepted skills reorder of the same list", () => {
    const base = resume();
    const job = jd(["HTML5", "React", "Node.js"]);
    const reorder = tailoringReorders(base, job).find((s) => s.target.section === "skills");
    expect(reorder).toBeDefined();
    const rename = tailoringWording(base, job)[0]!;
    const all = [reorder!, rename];
    const built = buildTailored(base, all, [{ id: rename.id }, { id: reorder!.id }]);
    expect(built.skipped).toEqual([]);
    expect(built.resume.skills.flatMap((g) => g.skills)).toEqual(expect.arrayContaining(["HTML5", "React", "Node.js"]));
  });
});

describe("a JD term with alternatives: \"React / Angular\", \"Python / Java\"", () => {
  const mine = () =>
    withSkills([
      { category: "Languages", skills: ["Python3", "JavaScript"] },
      { category: "Frameworks", skills: ["ReactJS", "Node"] },
    ]);
  const job = jd(["React / Angular", "Python / Java"]);
  const skillsOf = (r: Resume) => r.skills.flatMap((g) => g.skills);
  const has = (r: Resume, key: string) => matchJob(r, job).terms.some((t) => t.key === key && t.credit > 0);

  it("renames to ONLY the one equivalent alternative, never the whole term", () => {
    const cards = tailoringWording(mine(), job);
    for (const c of cards) {
      if (c.op !== "rename") throw new Error("rename");
      for (const a of c.after) expect(a).not.toMatch(/Angular|Java\b|\//);
    }
    const r = cards[0];
    expect(r?.op === "rename" && r.before.map((b, i) => [b, r.after[i]])).toEqual([["ReactJS", "React"]]);
  });

  it("accepting it adds no skill: the matcher never counts Angular or Java", () => {
    const base = mine();
    const { resume: tailored } = buildTailored(base, tailoringWording(base, job), [{ id: "w1" }]);
    expect(skillsOf(tailored)).toEqual(["Python3", "JavaScript", "React", "Node"]);
    expect(skillsOf(tailored).join(" ")).not.toMatch(/Angular|Java\b/);
    const terms = matchJob(tailored, job).terms.map((t) => t.term);
    expect(terms).toEqual(["React / Angular", "Python / Java"]);
    expect(tailored.skills.flatMap((g) => g.skills).some((s) => /angular/i.test(s))).toBe(false);
    expect(has(tailored, matchJob(tailored, job).terms[0]!.key)).toBe(true); // met by React alone
  });

  it("a rename to a list is refused when built, applied or checked (never-invent on rename cards)", () => {
    expect(isSameSkillSpelling("React", "React / Angular")).toBe(false);
    expect(isSameSkillSpelling("ReactJS", "React / Angular")).toBe(false);
    expect(isSameSkillSpelling("Python", "Python / Java")).toBe(false);
    expect(isSameSkillSpelling("Python3", "Python | Java")).toBe(false);
    const forged: ResumeEdit = { id: "w9", op: "rename", target: { section: "skills", field: "skills" }, before: ["ReactJS", "Python3"], after: ["React / Angular", "Python / Java"], reason: "x" };
    expect(applyResumeEdits(mine(), [forged]).ok).toBe(false);
    expect(diagnoseEdit(mine(), forged)).not.toBeNull();
    // A JD alternative the resume doesn't have is never a rename target, even when the alias table would allow it.
    expect(tailoringWording(withSkills([{ category: "Languages", skills: ["Python"] }]), jd(["Python / Java"]))).toEqual([]);
  });

  it("a model's skills edit that writes the list is dropped: every alternative must be the resume's own", async () => {
    const { postFilterTailoring } = await import("./filter");
    const base = withSkills([
      { category: "Languages", skills: ["Python", "JavaScript"] },
      { category: "Frameworks", skills: ["React", "Node.js"] },
    ]);
    const out = postFilterTailoring(
      { ...base, certifications: [] },
      [
        { op: "replace", target: { section: "skills", itemId: "sk1", field: "skills", index: 0 }, before: "React", after: "React / Angular", reason: "x", priority: "low" },
        { op: "replace", target: { section: "skills", itemId: "sk0", field: "skills", index: 0 }, before: "Python", after: "Python / Java", reason: "x", priority: "low" },
      ],
      { discarded: emptyInvalidTargetCounts(), addedItems: 0, overLimit: 0 },
      job,
    );
    expect(out.suggestions).toEqual([]);
    expect(out.dropReasons.jdSkillNotInResume).toBe(2);
  });
});

describe("what changed, with the job's wording", () => {
  it("lists renames apart from added skills, and still sees a reorder", async () => {
    const { tailoringChanges } = await import("./tailored");
    const base = resume();
    const job = jd(["HTML5", "React", "Node.js"]);
    const reorder = tailoringReorders(base, job).find((s) => s.target.section === "skills")!;
    const rename = tailoringWording(base, job)[0]!;
    const built = buildTailored(base, [reorder, rename], [{ id: reorder.id }, { id: rename.id }]);
    const changes = tailoringChanges(base, built.resume);
    expect(changes.skillsRenamed).toEqual([
      { from: "HTML", to: "HTML5" },
      { from: "ReactJS", to: "React" },
      { from: "Node", to: "Node.js" },
    ]);
    expect(changes.skillsAdded).toEqual([]);
    expect(changes.reordered.skills).toBe(true);
  });
});
