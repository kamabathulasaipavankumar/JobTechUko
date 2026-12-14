import { describe, expect, it } from "vitest";
import { UI_ENGINEER_EXTRACTION, UI_ENGINEER_JD, UI_ENGINEER_NOW, UI_ENGINEER_RESUME } from "../fixtures/ui-engineer-job";
import { experienceLine, parseExperienceTerm, resumeExperience } from "./experience";
import { postFilterTailoring, unstatedYears } from "./filter";
import { emptyInvalidTargetCounts } from "../edits/diagnose";
import type { TextResumeEdit } from "../edits/schema";
import type { AnalysisSuggestion } from "../ai/analysis";
import { MAX_REORDERS, tailoringReorders } from "./reorders";
import { groundExtraction, termInJd } from "./job";
import { ResumeSchema } from "../schemas/resume";
import { jobTerms, matchJob, SCORE_VERSION } from "./match";
import { findTerm, isConceptTerm, resumePlaces, termAlternatives, textHasTerm, wordStem } from "./terms";

const resume = ResumeSchema.parse(UI_ENGINEER_RESUME);
const match = () => matchJob(resume, UI_ENGINEER_EXTRACTION, UI_ENGINEER_NOW);
const termOf = (label: string) => match().terms.find((t) => t.term === label);

describe("scoring v4 on the UI Engineer case", () => {
  it("is version 5", () => expect(SCORE_VERSION).toBe(5));

  it("A1: alternatives in one term are one requirement, met by any part", () => {
    expect(termAlternatives("CSS3/SCSS")).toEqual(["CSS3", "SCSS"]);
    expect(termAlternatives("NPM/Yarn")).toEqual(["NPM", "Yarn"]);
    expect(termAlternatives("Jenkins / GitHub Actions / Azure DevOps")).toEqual(["Jenkins", "GitHub Actions", "Azure DevOps"]);
    expect(termAlternatives("Java or Kotlin")).toEqual(["Java", "Kotlin"]);
    expect(termAlternatives("data visualization libraries (AmCharts, D3.js)")).toEqual(["data visualization", "AmCharts", "D3.js"]);
    // Terms that read as one are never split; "and" asks for both.
    for (const t of ["CI/CD", "TCP/IP", "UI/UX", "HTML and CSS", "React"]) expect(termAlternatives(t), t).toEqual([t]);

    expect(termOf("CSS3/SCSS")).toMatchObject({ credit: 1 });
    expect(termOf("NPM/Yarn")).toMatchObject({ credit: 1 });
    expect(termOf("Jenkins / GitHub Actions / Azure DevOps")).toMatchObject({ credit: 1 });
    // None of AmCharts, D3.js or "data visualization" is in the resume: still missing (honest).
    expect(termOf("data visualization libraries (AmCharts, D3.js)")).toMatchObject({ credit: 0 });
  });

  it("A1: a degree with a field (\"B.Tech / B.E. in Computer Science\") is the one education requirement", () => {
    const degree = match().terms.find((t) => t.key === "degree");
    expect(degree).toMatchObject({ term: "B.Tech / B.E. in Computer Science", credit: 1 });
    expect(jobTerms(UI_ENGINEER_EXTRACTION).scorable.filter((t) => t.key === "degree")).toHaveLength(1);
  });

  it("A6: \"React\" is not found inside \"React Testing Library\"", () => {
    expect(textHasTerm("Unit tested UI flows with Jest and React Testing Library", "React")).toBe(false);
    expect(textHasTerm("Unit tested UI flows with Jest and React Testing Library", "React Testing Library")).toBe(true);
    expect(textHasTerm("Unit tested UI flows with Jest and React Testing Library", "RTL")).toBe(true);
    expect(textHasTerm("Set up pipelines in Azure DevOps", "Azure")).toBe(false);
    expect(textHasTerm("Built screens in React and tested them with React Testing Library", "React")).toBe(true);
    expect(textHasTerm("Built a React Native app", "React")).toBe(false);
    // A name that implies the shorter one is not consumed.
    expect(textHasTerm("Ran CI/CD migrations", "CI/CD")).toBe(true);

    const reactPlaces = findTerm(resumePlaces(resume), "React").map((p) => p.label);
    expect(reactPlaces).toContain("Skills");
    expect(reactPlaces).toContain("Software Engineer at Example Software Pvt Ltd"); // the Redux bullet
    const rtlBullet = "Unit tested UI flows with Jest and React Testing Library, raising coverage to 80%";
    expect(textHasTerm(rtlBullet, "React")).toBe(false);
  });
});

describe("A3: word forms of concept words", () => {
  it("stems", () => {
    expect(wordStem("accessible")).toBe(wordStem("accessibility"));
    expect(wordStem("optimized")).toBe(wordStem("optimization"));
    expect(wordStem("tested")).toBe(wordStem("testing"));
  });

  it("concept terms match other forms in one line; names don't", () => {
    expect(textHasTerm("Made the customer portal accessible to screen-reader users", "accessibility")).toBe(true);
    expect(textHasTerm("Optimized page load performance by code-splitting routes", "performance optimization")).toBe(true);
    expect(textHasTerm("Unit tested UI flows with Jest", "unit testing")).toBe(true);
    // Both words must be in the same line.
    expect(textHasTerm("Optimized SQL queries.\nWrote performance notes", "performance optimization")).toBe(false);
    // A name is not a word form.
    expect(textHasTerm("Built reports in Microsoft Access", "accessibility")).toBe(false);
    expect(isConceptTerm("Performance Optimization")).toBe(true);
    expect(isConceptTerm("maintainability")).toBe(true);
    for (const t of ["GitHub", "SCSS", "Node.js", "React", "CSS3", "React Testing Library"]) expect(isConceptTerm(t), t).toBe(false);
  });

  it("the fixture: accessibility, unit testing (scored) and performance optimization (not scored) are found in the work bullets", () => {
    for (const label of ["accessibility", "unit testing"]) {
      const t = termOf(label);
      expect(t, label).toMatchObject({ credit: 0.6 });
      expect(t!.places.map((p) => p.label)).toEqual(["Software Engineer at Example Software Pvt Ltd"]);
    }
    // A process word (not scored), but its status is found the same way.
    const perf = match().generic.find((g) => g.term === "performance optimization");
    expect(perf?.places.map((p) => p.label)).toEqual(["Software Engineer at Example Software Pvt Ltd"]);
  });
});

describe("A5: ways of working are not scored; the extraction keeps only what the JD says", () => {
  it("code reviews, pair programming, growth mindset, continuous improvement, Agile: Also mentioned, each with its status", () => {
    const m = match();
    const apart = [...m.soft, ...m.generic];
    for (const t of ["code reviews", "pair programming", "growth mindset", "continuous improvement", "Agile"]) {
      expect(apart.map((a) => a.term), t).toContain(t);
      expect(m.terms.map((x) => x.term), t).not.toContain(t);
    }
    // Every item has a status: where the resume shows it, or nowhere.
    for (const a of apart) expect(Array.isArray(a.places), a.term).toBe(true);
  });

  it("a phrase the JD never says is dropped (\"feedback orientation\"); everything else stays", () => {
    expect(termInJd("feedback orientation", UI_ENGINEER_JD)).toBe(false);
    for (const t of ["2+ years frontend development", "CSS3/SCSS", "accessibility", "data visualization libraries (AmCharts, D3.js)", "B.Tech / B.E. in Computer Science", "growth mindset", "performance optimization", "unit testing"]) {
      expect(termInJd(t, UI_ENGINEER_JD), t).toBe(true);
    }
    const { extraction, dropped } = groundExtraction(UI_ENGINEER_EXTRACTION, UI_ENGINEER_JD);
    expect(dropped).toBe(1);
    expect(extraction.keywords).not.toContain("feedback orientation");
    expect(extraction.mustHave).toEqual(UI_ENGINEER_EXTRACTION.mustHave);
  });
});

describe("A4: experience requirements are not skills", () => {
  it("parses years-of-experience terms", () => {
    expect(parseExperienceTerm("2+ years frontend development")).toEqual({ minYears: 2, area: "frontend development" });
    expect(parseExperienceTerm("1-3 years of experience in Java")).toEqual({ minYears: 1, area: "Java" });
    expect(parseExperienceTerm("Minimum 2 years experience")).toEqual({ minYears: 2, area: null });
    expect(parseExperienceTerm("3 yrs+ React")).toEqual({ minYears: 3, area: "React" });
    for (const t of ["React", "B.Tech", "HTML5", "2D CAD", "Excel 2019"]) expect(parseExperienceTerm(t), t).toBeNull();
  });

  it("computes years from dates: work in full, internships apart (counted half), overlaps once", () => {
    expect(resumeExperience(resume, UI_ENGINEER_NOW)).toEqual({ work: 35 / 12, internships: 0.5 });
    const overlapping = {
      ...resume,
      experience: [
        { ...resume.experience[0]!, dates: { start: "2024-01", end: "2024-12", current: false } },
        { ...resume.experience[0]!, id: "x", dates: { start: "2024-07", end: "2025-06", current: false } },
      ],
    };
    expect(resumeExperience(overlapping, UI_ENGINEER_NOW).work).toBe(1.5);
  });

  it("merges overlapping ranges before summing: nested, chained and current ranges, internships during a job", () => {
    const job = resume.experience[0]!;
    const intern = resume.experience[1]!;
    const at = (id: string, base: typeof job, dates: typeof job.dates) => ({ ...base, id, dates });
    const merged = {
      ...resume,
      experience: [
        at("a", job, { start: "2023-01", end: "2023-12", current: false }), // 12 months
        at("b", job, { start: "2023-03", end: "2023-08", current: false }), // inside a: +0
        at("c", job, { start: "2023-10", end: "2024-06", current: false }), // overlaps a: +6 (2024-01..06)
        at("d", job, { start: "2024-04", current: true }), // overlaps c, current (counted to 2026-11): +29 (2024-07..2026-11)
        at("i1", intern, { start: "2022-06", end: "2022-11", current: false }), // 6 months before any job
        at("i2", intern, { start: "2022-09", end: "2023-02", current: false }), // +3 (2022-12..2023-02 minus a's 2023-01..02) = +1
        at("i3", intern, { start: "2025-01", end: "2025-06", current: false }), // inside job d: +0
      ],
    };
    const years = resumeExperience(merged, UI_ENGINEER_NOW);
    expect(years.work * 12).toBeCloseTo(47);
    expect(years.internships * 12).toBeCloseTo(7);
    // Summed without merging: 12 + 6 + 9 + 32 = 59 months of work, and 12 of internships.
  });

  it("a years claim the resume doesn't state is caught (the summary's \"3 years\" is fine)", () => {
    expect(unstatedYears(resume, "Frontend engineer with about 3 years of experience in React")).toEqual([]);
    expect(unstatedYears(resume, "Frontend engineer with 2+ years of frontend development")).toEqual(["2+ years"]);
  });

  it("the fixture: not scored, shown as Met with ~2.9 years", () => {
    const m = match();
    expect(m.terms.map((t) => t.term)).not.toContain("2+ years frontend development");
    expect(m.experience).toHaveLength(1);
    expect(m.experience[0]).toMatchObject({ minYears: 2, area: "frontend development", met: true });
    expect(experienceLine(m.experience[0]!)).toBe(
      "Experience: 2+ years of frontend development asked, you have ~2.9 years of work (plus 6 months of internships, counted as half): Met",
    );
    const short = matchJob(resume, { ...UI_ENGINEER_EXTRACTION, mustHave: [], experience: [{ minYears: 4, area: null }] }, UI_ENGINEER_NOW);
    expect(short.experience[0]).toMatchObject({ met: false });
  });
});

describe("B3/B4: reorders on the UI Engineer case", () => {
  it("one skills card (no category moves), a bullet moved only when clearly more relevant, short reasons, at most 3", () => {
    const cards = tailoringReorders(resume, UI_ENGINEER_EXTRACTION);
    expect(cards.length).toBeLessThanOrEqual(MAX_REORDERS);
    expect(cards.map((c) => [c.target.section, c.target.itemId ?? null, c.target.field])).toEqual([
      ["experience", "exp-work", "bullets"],
      ["skills", null, "skills"],
    ]);
    const [bullets, skills] = cards;
    // The Jest / React Testing Library bullet (8) beats the React / Redux one (6) by a keyword's weight: moved to the top alone.
    if (bullets?.op !== "reorder" || skills?.op !== "reorder") throw new Error("expected two reorders");
    expect(bullets.after[0]).toBe("Unit tested UI flows with Jest and React Testing Library, raising coverage to 80%");
    expect(bullets.after.slice(1)).toEqual(resume.experience[0]!.bullets.filter((_, i) => i !== 4));
    expect(bullets.reason).toBe("Puts your Jest testing first: this job asks for Jest and React Testing Library.");
    expect(skills.reason).toBe("Lists the skills this job asks for first in each group: Redux, React, Jest and more.");
    expect(skills.after).toEqual([
      "HTML5", "CSS3", "JavaScript", "TypeScript",
      "Redux", "React", "Material UI",
      "Jest", "React Testing Library", "Yarn", "npm", "GitHub Actions", "Webpack", "Git",
    ]);
    for (const c of cards) expect(c.reason.length).toBeLessThan(110);
  });

  it("no bullet reorder when the best bullet is only slightly more relevant", () => {
    const close = { ...resume, experience: [{ ...resume.experience[0]!, bullets: ["Integrated REST APIs for billing", "Built React components with Redux"] }] };
    // REST APIs 3 vs React + Redux 6: moved. With only React (3) vs REST APIs (3): not moved.
    expect(tailoringReorders(close, UI_ENGINEER_EXTRACTION).some((c) => c.target.field === "bullets")).toBe(true);
    const tie = { ...resume, experience: [{ ...resume.experience[0]!, bullets: ["Integrated REST APIs for billing", "Built React components"] }] };
    expect(tailoringReorders(tie, UI_ENGINEER_EXTRACTION).some((c) => c.target.field === "bullets")).toBe(false);
  });
});

describe("B1: false rejections found by the eval are fixed; real inventions stay blocked", () => {
  const ex = UI_ENGINEER_EXTRACTION;
  const wire = { discarded: emptyInvalidTargetCounts(), addedItems: 0, overLimit: 0 };
  const replace = (target: TextResumeEdit["target"], before: string, after: string): AnalysisSuggestion => ({ op: "replace", target, before, after, reason: "r", priority: "medium" });
  const intern = { section: "experience", itemId: "exp-intern", field: "bullets", index: 0 } as const;
  const work = (index: number) => ({ section: "experience", itemId: "exp-work", field: "bullets", index }) as const;

  it("\"responsive UI\" for a resume that says \"responsive landing pages\" is kept", () => {
    const out = postFilterTailoring(resume, [replace(intern, resume.experience[1]!.bullets[0]!, "Developed responsive UI landing pages using HTML5, CSS3 and JavaScript")], wire, ex);
    expect(out.dropReasons.jdSkillNotInResume).toBe(0);
    expect(out.suggestions).toHaveLength(1);
  });

  it("the expected summary for this job passes: \"Accessibility (WCAG)\" and \"accessible\" are one term, at most 8", () => {
    expect(jobTerms({ ...ex, mustHave: [...ex.mustHave, "Accessibility (WCAG)"], keywords: ["accessible", ...ex.keywords] }).scorable.filter((t) => /access/i.test(t.term))).toHaveLength(1);
    const summary = "Frontend engineer with about 3 years of experience building responsive, accessible UIs in React and Redux, integrating REST APIs and unit testing with Jest and React Testing Library.";
    const out = postFilterTailoring(resume, [replace({ section: "summary", field: "summary" }, resume.summary!, summary)], wire, ex, { collectRejected: true });
    expect(out.rejected).toEqual([]);
    expect(out.suggestions).toHaveLength(1);
  });

  it("a JD way of working or technique the resume never mentions is blocked (\"profiling\", \"code reviews\")", () => {
    const withProfiling = { ...ex, keywords: [...ex.keywords, "profiling"] };
    const out = postFilterTailoring(resume, [
      replace(work(3), resume.experience[0]!.bullets[3]!, "Improved page performance through Webpack code-splitting and profiling techniques"),
      replace(work(1), resume.experience[0]!.bullets[1]!, "Integrated REST APIs for billing and user management screens and took part in code reviews"),
    ], wire, withProfiling, { collectRejected: true });
    expect(out.suggestions).toEqual([]);
    expect(out.rejected.map((r) => [r.reason, r.terms])).toEqual([
      ["jdSkillNotInResume", ["profiling"]],
      ["jdSkillNotInResume", ["code reviews"]],
    ]);
  });

  it("real inventions and drops stay blocked: WCAG, a dropped number, a dropped \"reusable\"", () => {
    const out = postFilterTailoring(resume, [
      replace(work(2), resume.experience[0]!.bullets[2]!, "Improved accessibility (WCAG) of the customer portal by fixing keyboard navigation and ARIA labels"),
      replace(work(4), resume.experience[0]!.bullets[4]!, "Wrote unit tests with Jest and React Testing Library for UI flows"),
      replace(work(0), resume.experience[0]!.bullets[0]!, "Built responsive React and Redux UI components for an internal support dashboard used by 40 agents"),
    ], wire, { ...ex, mustHave: [...ex.mustHave, "WCAG"] }, { collectRejected: true });
    expect(out.suggestions).toEqual([]);
    expect(out.rejected.map((r) => [r.reason, r.terms])).toEqual([
      ["jdSkillNotInResume", ["WCAG"]],
      ["neverDrop", ["80"]],
      ["neverDrop", ["reusable"]],
    ]);
  });
});

describe("follow-ups from the final eval", () => {
  const ex = UI_ENGINEER_EXTRACTION;
  const wire = { discarded: emptyInvalidTargetCounts(), addedItems: 0, overLimit: 0 };
  const summary = (after: string): AnalysisSuggestion => ({ op: "replace", target: { section: "summary", field: "summary" }, before: resume.summary!, after, reason: "r", priority: "high" });

  it("\"accessible UI\" is met by the resume's \"accessible\" (UI is only what it's about)", () => {
    expect(textHasTerm("Made the customer portal accessible to screen-reader users", "accessible UI")).toBe(true);
    expect(textHasTerm("Built UI flows", "accessible UI")).toBe(false);
  });

  it("a natural summary with 9 job terms is kept; a keyword list is stuffing", () => {
    const natural = "Frontend engineer with about 3 years of experience building responsive, accessible UIs in React and Redux, adopting TypeScript, integrating REST APIs, and writing unit tests with Jest and React Testing Library.";
    const listy = "Frontend engineer with about 3 years of experience building UI components using JavaScript, TypeScript, HTML5, CSS3, React and Redux.";
    const out = postFilterTailoring(resume, [summary(natural), summary(listy)], wire, ex, { collectRejected: true });
    expect(out.suggestions.map((s) => s.op !== "reorder" && s.after)).toEqual([natural]);
    expect(out.rejected.map((r) => r.reason)).toEqual(["jdStuffing"]);
  });

  it("a replace that changes nothing is dropped", () => {
    const noop: AnalysisSuggestion = { op: "replace", target: { section: "skills", itemId: "sk-tools", field: "skills", index: 4 }, before: "Jest", after: "Jest", reason: "r", priority: "low" };
    expect(postFilterTailoring(resume, [noop], wire, ex).suggestions).toEqual([]);
  });
});
