import { describe, expect, it } from "vitest";
import type { StoredSuggestion } from "./ai/analysis";
import { isExperienced } from "./application-email/template";
import { applyResumeEdits } from "./edits/apply";
import { ResumeEditSchema } from "./edits/schema";
import { experiencedResume } from "./fixtures/experienced-resume";
import { draftToResume } from "./import/map";
import { createEmptyResume } from "./resume-factory";
import { ResumeSchema, type Experience, type Resume } from "./schemas/resume";
import { buildTailored } from "./tailoring/accept";
import { resumeExperience } from "./tailoring/experience";
import { applyUserSkills } from "./tailoring/user-skills";

/**
 * Job switchers P1: no path that creates or copies an experience entry picks
 * "internship" for the student. The editor form (experience-form.test.tsx) and
 * duplicate (dashboard actions.test.ts) are tested in apps/web; Edit on the page
 * edits only an entry's role, organization and location (inline-entries.test.ts),
 * so it can neither add an entry nor set a type.
 */
const NOW = new Date(2026, 11, 15);
const base = ResumeSchema.parse(experiencedResume);
const types = (r: Resume) => r.experience.map((e) => e.type);
const counter = () => {
  let n = 0;
  return () => `id-${++n}`;
};

describe("no creation path defaults to internship", () => {
  it("new resumes start with no experience, either way", () => {
    for (const start of ["first", "experienced"] as const) {
      expect(createEmptyResume({ fullName: "Asha Rao", email: "asha@example.com", start }).experience).toEqual([]);
    }
  });

  it("import keeps the file's type and leaves a missing one unset", () => {
    const { resume } = draftToResume(
      {
        experience: [
          { role: "Software Engineer", organization: "Example Payments", bullets: ["Built the refund API"] },
          { type: null, role: "Analyst", organization: "Example Logistics", bullets: [] },
          { type: "full_time", role: "Developer", organization: "Example Labs", bullets: [] },
          { type: "internship", role: "Intern", organization: "Example Studio", bullets: [] },
        ],
      },
      { newId: counter() },
    );
    expect(types(resume)).toEqual([undefined, undefined, "full_time", "internship"]);
    // Incomplete until the student chooses: it can't be created as is.
    expect(ResumeSchema.safeParse(resume).success).toBe(false);
  });

  it("a tailored copy keeps every entry and its type", () => {
    const bullet = base.experience[0]!.bullets[0]!;
    const suggestions: StoredSuggestion[] = [{
      id: "s1", op: "replace", target: { section: "experience", itemId: "exp-1", field: "bullets", index: 0 },
      before: bullet, after: `${bullet.replace(/\.$/, "")} for [N] merchants.`, reason: "x",
    }];
    const { resume: tailored, applied } = buildTailored(base, suggestions, [{ id: "s1" }]);
    expect(applied).toHaveLength(1);
    expect(types(tailored)).toEqual(types(base));
    const { resume: withSkill } = applyUserSkills(base, [{
      id: "u1", term: "Docker", level: "working", entry: { section: "experience", itemId: "exp-2", line: "Ran the order service in Docker." },
    }]);
    expect(withSkill.experience.map((e) => [e.id, e.type])).toEqual(base.experience.map((e) => [e.id, e.type]));
  });

  it("an edit can't add an experience entry or change a type", () => {
    // Refused by the edit schema, or else by applyResumeEdits: either way nothing changes.
    const refused = (raw: unknown) => {
      const edit = ResumeEditSchema.safeParse(raw);
      return !edit.success || !applyResumeEdits(base, [edit.data]).ok;
    };
    expect(refused({ op: "add", target: { section: "experience", field: "items", itemId: "new" }, after: "Intern" })).toBe(true);
    expect(refused({ op: "replace", target: { section: "experience", itemId: "exp-1", field: "type" }, before: "full_time", after: "internship" })).toBe(true);
  });
});

describe("only a chosen paid type counts as work", () => {
  const only = (type: Experience["type"] | undefined): Resume => ({ ...base, experience: [{ ...base.experience[1]!, type: type as Experience["type"] }] });

  it("volunteer work counts 0 toward years and isn't experience for emails", () => {
    expect(resumeExperience(only("volunteer"), NOW)).toEqual({ work: 0, internships: 0 });
    expect(isExperienced(only("volunteer"))).toBe(false);
  });

  it("an unset type counts nothing until it's chosen", () => {
    expect(resumeExperience(only(undefined), NOW)).toEqual({ work: 0, internships: 0 });
    expect(isExperienced(only(undefined))).toBe(false);
    expect(isExperienced(only("full_time"))).toBe(true);
  });
});
