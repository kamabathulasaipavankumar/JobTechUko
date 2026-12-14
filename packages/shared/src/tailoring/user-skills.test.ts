import { describe, expect, it } from "vitest";
import { applyResumeEdits, invertEdit } from "../edits/apply";
import { diagnoseEdit, emptyInvalidTargetCounts } from "../edits/diagnose";
import { sampleResume } from "../fixtures/sample-resume";
import { postFilterTailoring } from "./filter";
import { ResumeSchema, type Resume } from "../schemas/resume";
import type { JobExtraction } from "./job";
import { matchJob } from "./match";
import { TailorProposalsRequestSchema } from "./stream";
import { ResumeTailoringSchema } from "./tailored";
import {
  applyUserSkills,
  cleanUserLine,
  FAMILIAR_GROUP,
  OTHER_GROUP,
  skillGroupFor,
  type UserSkill,
  userSkillEdits,
  UserSkillsSchema,
} from "./user-skills";

const resume = (groups?: Array<{ category: string; skills: string[] }>): Resume => {
  const base = ResumeSchema.parse(sampleResume);
  return groups ? { ...base, skills: groups.map((g, i) => ({ id: `sk${i}`, ...g })) } : base;
};
const plain = () =>
  resume([
    { category: "Languages", skills: ["JavaScript", "Python"] },
    { category: "Frameworks", skills: ["React"] },
    { category: "Tools", skills: ["Git"] },
  ]);
const skill = (over: Partial<UserSkill> = {}): UserSkill => ({ id: "u1", term: "Docker", level: "familiar", entry: null, ...over });

const jd: JobExtraction = {
  isJobDescription: true,
  role: "Backend Developer",
  company: "Example Tech",
  seniority: "fresher",
  mustHave: ["Docker", "React", "TypeScript"],
  keywords: ["Git"],
  niceToHave: [],
  responsibilities: [],
};

describe("the student's line: cleanup only", () => {
  it("trims, collapses spaces, capitalises the first letter and adds a full stop; nothing else", () => {
    expect(cleanUserLine("  containerised   the api with docker  ")).toBe("Containerised the api with docker.");
    expect(cleanUserLine("Wrote a Dockerfile!")).toBe("Wrote a Dockerfile!");
    expect(cleanUserLine("used it for 3 apps.")).toBe("Used it for 3 apps.");
  });
});

describe("which group", () => {
  it("Familiar goes to a Familiar group (reused if there is one)", () => {
    expect(skillGroupFor(plain().skills, "Docker", "familiar")).toEqual({ id: "skills-familiar", category: FAMILIAR_GROUP, isNew: true });
    const has = resume([{ category: "Tools (familiar)", skills: ["Jira"] }]);
    expect(skillGroupFor(has.skills, "Docker", "familiar")).toEqual({ id: "sk0", category: "Tools (familiar)", isNew: false });
  });

  it("Working knowledge goes to the best-fitting group, else Other; never one group per skill", () => {
    expect(skillGroupFor(plain().skills, "TypeScript", "working")).toMatchObject({ id: "sk0", isNew: false });
    expect(skillGroupFor(plain().skills, "Next.js", "working")).toMatchObject({ id: "sk1", isNew: false });
    expect(skillGroupFor(plain().skills, "Docker", "working")).toMatchObject({ id: "sk2", isNew: false }); // cloud → Tools
    expect(skillGroupFor(plain().skills, "MongoDB", "working")).toEqual({ id: "skills-other", category: OTHER_GROUP, isNew: true });
    const withOther = resume([{ category: "Other", skills: ["Canva"] }]);
    expect(skillGroupFor(withOther.skills, "MongoDB", "working")).toMatchObject({ id: "sk0", isNew: false });
    // Two working-knowledge skills with no fitting group share one Other group.
    const two = applyUserSkills(plain(), [skill({ id: "a", term: "MongoDB", level: "working" }), skill({ id: "b", term: "Redis", level: "working" })]);
    expect(two.resume.skills.filter((g) => g.category === OTHER_GROUP)).toEqual([{ id: "skills-other", category: OTHER_GROUP, skills: ["MongoDB", "Redis"] }]);
  });
});

describe("adding to the tailored copy", () => {
  it("Familiar, Skills only: a Familiar group with the skill, and the match goes up", () => {
    const base = plain();
    const { resume: tailored, skipped } = applyUserSkills(base, [skill()]);
    expect(skipped).toEqual([]);
    expect(tailored.skills.at(-1)).toEqual({ id: "skills-familiar", category: "Familiar", skills: ["Docker"] });
    expect(matchJob(tailored, jd).score!).toBeGreaterThan(matchJob(base, jd).score!);
    expect(base.skills).toHaveLength(3); // the base object is never changed
  });

  it("with an entry: the skill plus the student's line as a new bullet there", () => {
    const base = resume();
    const exp = base.experience[0]!;
    const { resume: tailored } = applyUserSkills(base, [
      skill({ level: "working", entry: { section: "experience", itemId: exp.id, line: "  wrote the  dockerfile for the billing api" } }),
    ]);
    expect(tailored.experience[0]!.bullets.at(-1)).toBe("Wrote the dockerfile for the billing api.");
    expect(tailored.skills.flatMap((g) => g.skills)).toContain("Docker");
  });

  it("a skill already listed (any spelling) isn't added twice; a gone entry skips the skill", () => {
    expect(userSkillEdits(plain(), skill({ term: "ReactJS" }))).toEqual([]);
    const gone = applyUserSkills(plain(), [skill({ entry: { section: "projects", itemId: "nope", line: "Used it" } })]);
    expect(gone.skipped).toEqual(["u1"]);
  });

  it("the base write is plain edits: one applyResumeEdits call, undone in reverse order", () => {
    const base = plain();
    const edits = userSkillEdits(base, skill());
    expect(edits.map((e) => [e.op, e.target.field])).toEqual([
      ["add", "items"],
      ["add", "skills"],
    ]);
    const applied = applyResumeEdits(base, edits);
    if (!applied.ok) throw new Error("apply");
    const undone = applyResumeEdits(applied.resume, edits.map(invertEdit).reverse());
    expect(undone.ok && undone.resume.skills).toEqual(base.skills);
    // A model can never add a group: `items` isn't an editable field.
    expect(diagnoseEdit(base, edits[0]!)).toBe("fieldNotEditable");
  });
});

describe("server validation and evidence", () => {
  it("at most 20, a skill of at most 60 characters, a line of at most 200; too long for Skills needs an entry", () => {
    const ok = { resumeId: "00000000-0000-4000-8000-000000000001", jobId: "00000000-0000-4000-8000-000000000002" };
    expect(TailorProposalsRequestSchema.safeParse({ ...ok, userSkills: [skill()] }).success).toBe(true);
    expect(UserSkillsSchema.safeParse(Array.from({ length: 21 }, (_, i) => skill({ id: `u${i}` }))).success).toBe(false);
    expect(UserSkillsSchema.safeParse([skill({ term: "x".repeat(61) })]).success).toBe(false);
    expect(UserSkillsSchema.safeParse([skill({ entry: { section: "projects", itemId: "p1", line: "x".repeat(201) } })]).success).toBe(false);
    expect(UserSkillsSchema.safeParse([skill({ term: "data visualization libraries (AmCharts, D3)" })]).success).toBe(false);
    expect(
      UserSkillsSchema.safeParse([skill({ term: "data visualization libraries (AmCharts, D3)", entry: { section: "projects", itemId: "p1", line: "Built charts with D3" } })])
        .success,
    ).toBe(true);
  });

  it("an added skill is resume evidence: a summary rewrite may name it", () => {
    const base = plain();
    const summary = {
      id: "s1",
      op: "replace" as const,
      target: { section: "summary" as const, field: "summary" },
      before: base.summary ?? "",
      after: `${base.summary ?? ""} Familiar with Docker.`.trim(),
      reason: "Names Docker, which this job asks for.",
      priority: "medium" as const,
    };
    expect(postFilterTailoring(base, [summary], { discarded: emptyInvalidTargetCounts(), addedItems: 0, overLimit: 0 }, jd).suggestions).toEqual([]);
    const withDocker = applyUserSkills(base, [skill()]).resume;
    expect(postFilterTailoring(withDocker, [summary], { discarded: emptyInvalidTargetCounts(), addedItems: 0, overLimit: 0 }, jd).suggestions.map((s) => s.id)).toEqual(["s1"]);
  });

  it("the saved copy keeps the student's additions in its tailoring metadata", () => {
    const meta = { v: 1, scoreVersion: 5, matchBefore: 40, matchAfter: 55, baseHash: "abc", tailoredAt: new Date().toISOString(), userAdded: [skill()] };
    expect(ResumeTailoringSchema.parse(meta).userAdded).toEqual([skill()]);
    const { userAdded: _old, ...older } = meta;
    expect(ResumeTailoringSchema.safeParse(older).success).toBe(true);
  });
});
