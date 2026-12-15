import { classifyJobTerm } from "./classify";
import { describe, expect, it } from "vitest";
import { findPlaceholders } from "../edits/placeholders";
import { ResumeSchema, type Resume } from "../schemas/resume";
import { sampleResume } from "../fixtures/sample-resume";
import type { JobExtraction } from "./job";
import { KNOW_TEMPLATES, knowSuggestionProblem, knowSuggestions } from "./know-suggestions";
import { UserSkillSchema } from "./user-skills";

/** Fictional: a web project, a frontend job, a commerce internship and a mechanical college project. */
const resume: Resume = ResumeSchema.parse({
  ...sampleResume,
  experience: [
    {
      id: "job-1",
      type: "full_time",
      role: "Frontend Developer",
      organization: "Example Web Studio Pvt Ltd - Bengaluru",
      bullets: ["Built landing pages in React for client sites.", "Fixed layout bugs reported by the QA team."],
    },
    {
      id: "intern-1",
      type: "internship",
      role: "Accounts Intern",
      organization: "Example Traders",
      bullets: ["Helped reconcile vendor invoices.", "Entered daily sales vouchers."],
    },
  ],
  projects: [
    { id: "proj-web", name: "Library API", techStack: ["Node.js", "Express"], bullets: ["Built REST endpoints for book loans."] },
    {
      id: "proj-mech",
      name: "Solar Dryer Design | Final Year Project - Mechanical Engineering Department",
      techStack: [],
      bullets: ["Designed a low-cost solar dryer for farm produce."],
    },
  ],
});

const job: JobExtraction = {
  isJobDescription: true,
  role: "Frontend Developer",
  company: "Example Co",
  seniority: "fresher",
  mustHave: ["React", "TypeScript", "Jest", "Storyblok", "PostgreSQL"],
  niceToHave: ["Docker", "Kubernetes"],
  keywords: ["unit testing"],
  responsibilities: ["Build reusable UI components and handle loading and error states"],
};

const texts = (skill: string, section: "experience" | "projects", itemId: string, level: "familiar" | "working") =>
  knowSuggestions({ resume, entry: { section, itemId }, skill, level, extraction: job }).map((s) => s.text);

const CASES = [
  ["Jest", "projects", "proj-web"],
  ["Storyblok", "experience", "job-1"],
  ["PostgreSQL", "experience", "job-1"],
  ["Tally ERP", "experience", "intern-1"],
  ["AutoCAD", "projects", "proj-mech"],
] as const;

describe("knowSuggestions", () => {
  it.each(CASES)("gives 2-3 drafts with one placeholder each: %s", (skill, section, id) => {
    for (const level of ["familiar", "working"] as const) {
      const drafts = knowSuggestions({ resume, entry: { section, itemId: id }, skill, level, extraction: job });
      expect(drafts.length).toBeGreaterThanOrEqual(2);
      expect(drafts.length).toBeLessThanOrEqual(3);
      for (const d of drafts) {
        expect(findPlaceholders(d.text)).toHaveLength(1);
        expect(d.text).toContain(skill);
        expect(d.text).not.toMatch(/\d/);
        expect(d.text).toMatch(/\.$/);
      }
    }
  });

  it("uses soft verbs for Familiar and doing verbs for Working", () => {
    const first = (level: "familiar" | "working") => texts("PostgreSQL", "experience", "job-1", level).map((t) => t.split(" ")[0]);
    expect(first("familiar").every((v) => ["Explored", "Used", "Learned"].includes(v!))).toBe(true);
    expect(first("working").some((v) => ["Built", "Integrated", "Implemented", "Wrote", "Created"].includes(v!))).toBe(true);
    expect(texts("Jest", "projects", "proj-web", "familiar")).not.toEqual(texts("Jest", "projects", "proj-web", "working"));
  });

  it("is deterministic", () => {
    expect(texts("Jest", "projects", "proj-web", "working")).toEqual(texts("Jest", "projects", "proj-web", "working"));
  });

  it("names only the skill and tools the entry already lists, never another JD term", () => {
    const all = CASES.flatMap(([s, sec, id]) => [...texts(s, sec, id, "familiar"), ...texts(s, sec, id, "working")]);
    for (const t of all) {
      expect(t).not.toMatch(/TypeScript|Kubernetes|Docker|reusable UI components/);
      expect(t).not.toMatch(/\bled\b|managed|spearheaded|expert|significantly/i);
    }
    // The tool slot uses the project's own stack.
    expect(texts("PostgreSQL", "projects", "proj-web", "working").join(" ")).toMatch(/Node\.js/);
  });

  it("never names the entry: the line is added under it", () => {
    const all = CASES.flatMap(([s, sec, id]) => [...texts(s, sec, id, "familiar"), ...texts(s, sec, id, "working")]);
    for (const t of all) expect(t).not.toMatch(/Library API|Example Web Studio|Example Traders|Solar Dryer|this project|this role|\bat\b/);
  });

  it("has at most one Learned draft, for Familiar only", () => {
    for (const sets of Object.values(KNOW_TEMPLATES)) {
      expect(sets.familiar.filter((t) => t.startsWith("Learned")).length).toBeLessThanOrEqual(1);
      expect(sets.working.some((t) => /\blearn/i.test(t))).toBe(false);
    }
  });

  it("uses the agreed wording", () => {
    expect(texts("Jest", "projects", "proj-web", "familiar")).toContain("Used Jest to test [which feature].");
    expect(texts("PostgreSQL", "experience", "job-1", "working")).toContain("Created PostgreSQL tables for [which feature].");
    for (const sets of Object.values(KNOW_TEMPLATES)) for (const t of [...sets.familiar, ...sets.working]) expect(t).not.toMatch(/small feature|Created the /);
  });

  it("gives nothing for an unknown entry or a list of alternatives", () => {
    expect(knowSuggestions({ resume, entry: { section: "projects", itemId: "nope" }, skill: "Jest", level: "working" })).toEqual([]);
    expect(knowSuggestions({ resume, entry: { section: "projects", itemId: "proj-web" }, skill: "React / Angular", level: "working" })).toEqual([]);
    expect(knowSuggestions({ resume, entry: { section: "projects", itemId: "proj-web" }, skill: "Jest [x]", level: "working" })).toEqual([]);
  });

  it("drops a draft with a number, a new tool, an inflation verb, praise or a JD duty", () => {
    const ctx = { skill: "Jest", entryCorpus: "library api node.js express built rest endpoints for book loans.", source: "Built REST endpoints", extraction: job, allowed: ["Jest", "Library API"] };
    expect(knowSuggestionProblem("Wrote Jest tests for [which feature] in Library API.", ctx)).toBeNull();
    expect(knowSuggestionProblem("Wrote 40 Jest tests for [which feature] in Library API.", ctx)).toBe("number");
    expect(knowSuggestionProblem("Wrote Jest and Cypress tests for [which feature] in Library API.", ctx)).toBe("invented");
    expect(knowSuggestionProblem("Led Jest testing for [which feature] in Library API.", ctx)).toBe("inflation");
    expect(knowSuggestionProblem("Wrote extensive Jest tests, significantly better, for [which feature].", ctx)).toBe("praise");
    expect(knowSuggestionProblem("Wrote Jest tests for [which feature] and React in Library API.", { ...ctx, entryCorpus: `${ctx.entryCorpus} react` })).toBeNull();
    expect(knowSuggestionProblem("Wrote Jest tests for [which feature] in TypeScript.", { ...ctx, entryCorpus: `${ctx.entryCorpus} typescript` })).toBeNull();
    expect(knowSuggestionProblem("Wrote Jest tests for [which feature] with unit testing.", ctx)).toBe("jdTerm");
    expect(knowSuggestionProblem("Used Jest to build reusable ui components for [which part].", ctx)).toBe("jdResponsibility");
    expect(knowSuggestionProblem("Wrote Jest tests in Library API.", ctx)).toBe("placeholders");
    expect(knowSuggestionProblem("Wrote Jest tests for [which feature] and [which part].", ctx)).toBe("placeholders");
  });
});

describe("UserSkillSchema line", () => {
  it("refuses a line that still holds a [placeholder]", () => {
    const base = { id: "u1", term: "Jest", level: "working" as const, basic: false };
    expect(UserSkillSchema.safeParse({ ...base, entry: { section: "projects", itemId: "proj-web", line: "Wrote Jest tests for [which feature]." } }).success).toBe(false);
    expect(UserSkillSchema.safeParse({ ...base, entry: { section: "projects", itemId: "proj-web", line: "Wrote Jest tests for the loans endpoint." } }).success).toBe(true);
  });
});

it.each(["SDK design", "API design", "system architecture", "backend development", "data modeling"])(
  "uses practice drafts for %s at both levels", (skill) => {
    expect(classifyJobTerm(skill)).toBe("skill");
    for (const level of ["working", "familiar"] as const) {
      const lines = texts(skill, "projects", "proj-web", level);
      expect(lines.length).toBeGreaterThanOrEqual(2);
      for (const line of lines) {
        expect(line).toContain(skill);
        expect(line).not.toMatch(/integrated|built|using|implemented/i);
        expect(findPlaceholders(line)).toHaveLength(1);
      }
      if (level === "working") expect(lines).toContain(`Worked on ${skill} for [which feature].`);
    }
  },
);
