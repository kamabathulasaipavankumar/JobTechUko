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
  fitsSkillsList,
  OTHER_GROUP,
  skillCategory,
  skillGroupFor,
  type UserSkill,
  userSkillEdits,
  UserSkillsSchema,
  userSkillText,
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
  // The student's own groups, as reported: a level-named group must never collect new skills.
  const mine = () =>
    resume([
      { category: "Languages", skills: ["JavaScript", "Python"] },
      { category: "Testing & Quality", skills: ["Jest"] },
      { category: "Tools & Practices", skills: ["Git"] },
      { category: "APIs & Backend", skills: ["Express"] },
      { category: "AI / GenAI (Familiar)", skills: ["LangChain"] },
    ]);

  it("by a category map into the best-fitting EXISTING group", () => {
    const g = mine().skills;
    expect(skillGroupFor(g, "automated testing")).toMatchObject({ category: "Testing & Quality", isNew: false });
    expect(skillGroupFor(g, "integration tests")).toMatchObject({ category: "Testing & Quality", isNew: false });
    expect(skillGroupFor(g, "Cypress")).toMatchObject({ category: "Testing & Quality", isNew: false });
    expect(skillGroupFor(g, "CI/CD")).toMatchObject({ category: "Tools & Practices", isNew: false });
    expect(skillGroupFor(g, "Docker")).toMatchObject({ category: "Tools & Practices", isNew: false });
    expect(skillGroupFor(g, "GitHub Actions")).toMatchObject({ category: "Tools & Practices", isNew: false });
    expect(skillGroupFor(g, "REST APIs")).toMatchObject({ category: "APIs & Backend", isNew: false });
    expect(skillGroupFor(g, "Node.js")).toMatchObject({ category: "APIs & Backend", isNew: false });
    expect(skillGroupFor(g, "backend development")).toMatchObject({ category: "APIs & Backend", isNew: false });
    expect(skillGroupFor(g, "TypeScript")).toMatchObject({ category: "Languages", isNew: false });
  });

  it("never a group named for a level (\"(Familiar)\"), whatever its topic", () => {
    const g = mine().skills;
    for (const term of ["automated testing", "CI/CD", "integration tests", "PyTorch", "Kubernetes", "Figma Make"]) {
      expect(skillGroupFor(g, term).category, term).not.toMatch(/familiar/i);
    }
  });

  it("a new group named for the category only when none fits; Other for a skill the map doesn't know", () => {
    const g = mine().skills;
    expect(skillGroupFor(g, "AWS")).toEqual({ id: "skills-cloud", category: "Cloud & DevOps", isNew: true });
    expect(skillGroupFor(g, "Azure")).toMatchObject({ category: "Cloud & DevOps", isNew: true });
    expect(skillGroupFor(g, "GCP")).toMatchObject({ category: "Cloud & DevOps", isNew: true });
    expect(skillGroupFor(g, "MongoDB")).toMatchObject({ category: "APIs & Backend", isNew: false }); // a backend group fits a database
    expect(skillGroupFor(plain().skills, "MongoDB")).toEqual({ id: "skills-database", category: "Databases", isNew: true });
    expect(skillGroupFor(g, "Salesforce")).toEqual({ id: "skills-other", category: OTHER_GROUP, isNew: true });
    // An existing fit wins over a new group: plain names like "Frameworks" and "Tools" fit too.
    const p = plain().skills;
    expect(skillGroupFor(p, "Next.js")).toMatchObject({ id: "sk1", isNew: false });
    expect(skillGroupFor(p, "Docker")).toMatchObject({ id: "sk2", isNew: false });
    expect(skillCategory("Jenkins")).toBe("tools");
    expect(skillCategory("React Testing Library")).toBe("testing");
  });

  it("two skills of one category share one new group; never one group per skill", () => {
    const two = applyUserSkills(plain(), [skill({ id: "a", term: "AWS" }), skill({ id: "b", term: "Azure" })]);
    expect(two.resume.skills.filter((g) => g.category === "Cloud & DevOps")).toEqual([{ id: "skills-cloud", category: "Cloud & DevOps", skills: ["AWS", "Azure"] }]);
  });
});

describe("Mark as basic knowledge", () => {
  it("writes \" (basic)\" after the skill inside its group, not a Familiar group", () => {
    const { resume: tailored } = applyUserSkills(plain(), [skill({ term: "Docker", basic: true })]);
    expect(tailored.skills.find((g) => g.id === "sk2")!.skills).toEqual(["Git", "Docker (basic)"]);
    expect(tailored.skills.some((g) => /familiar/i.test(g.category))).toBe(false);
    expect(userSkillText({ term: "Docker", basic: false })).toBe("Docker");
  });

  it("the matcher still finds it; it isn't added twice; it counts toward the 40-character limit", () => {
    const base = plain();
    const { resume: tailored } = applyUserSkills(base, [skill({ basic: true })]);
    expect(matchJob(tailored, jd).score!).toBeGreaterThan(matchJob(base, jd).score!);
    expect(userSkillEdits(tailored, skill({ basic: true }))).toEqual([]);
    expect(fitsSkillsList("x".repeat(35))).toBe(true);
    expect(fitsSkillsList("x".repeat(35), true)).toBe(false);
  });
});

describe("a JD term with alternatives", () => {
  it("never goes into Skills as the whole list", () => {
    expect(fitsSkillsList("React / Angular")).toBe(false);
    expect(fitsSkillsList("Python / Java")).toBe(false);
    expect(userSkillEdits(plain(), skill({ term: "React / Angular" }))).toEqual([]);
    // The student picks the one they know; only that one is added, and the JD term is kept for the badge.
    const { resume: tailored } = applyUserSkills(resume([{ category: "Languages", skills: ["Python"] }]), [skill({ term: "Java", jobTerm: "Python / Java" })]);
    expect(tailored.skills[0]!.skills).toEqual(["Python", "Java"]);
  });
});

describe("adding to the tailored copy", () => {
  it("Skills only: into its group, and the match goes up", () => {
    const base = plain();
    const { resume: tailored, skipped } = applyUserSkills(base, [skill()]);
    expect(skipped).toEqual([]);
    expect(tailored.skills.find((g) => g.id === "sk2")!.skills).toEqual(["Git", "Docker"]);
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
    const edits = userSkillEdits(base, skill({ term: "AWS" }));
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
