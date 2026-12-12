import { describe, expect, it } from "vitest";
import { sampleResume as sampleInput } from "../fixtures/sample-resume";
import { ResumeSchema } from "../schemas/resume";
import { UI_ENGINEER_RESUME as uiInput } from "../fixtures/ui-engineer-job";
import { checkNeverInvent } from "./never-invent";
import { unstatedYears, yearsClaims } from "./years-claims";

const sampleResume = ResumeSchema.parse(sampleInput);
const UI_ENGINEER_RESUME = ResumeSchema.parse(uiInput);

describe("yearsClaims", () => {
  it("reads the number and the kind of qualifier", () => {
    expect(yearsClaims("with about 3 years of experience")).toEqual([{ text: "about 3 years", n: "3", kind: "approx" }]);
    expect(yearsClaims("3+ years, over 2 yrs, three years")).toEqual([
      { text: "3+ years", n: "3", kind: "atLeast" },
      { text: "over 2 yrs", n: "2", kind: "atLeast" },
      { text: "three years", n: "3", kind: "exact" },
    ]);
    expect(yearsClaims("a 2-year diploma")).toEqual([{ text: "2-year", n: "2", kind: "exact" }]);
    expect(yearsClaims("CGPA 8.9/10, built in 2024")).toEqual([]);
  });
});

describe("unstatedYears", () => {
  const source = "frontend engineer with about 3 years of experience building web apps";
  it("allows the resume's own claim, any word of the same kind", () => {
    expect(unstatedYears("Frontend engineer with about 3 years of experience in React", source)).toEqual([]);
    expect(unstatedYears("Frontend engineer with around three years of React experience", source)).toEqual([]);
  });
  it("blocks a claim that drops or strengthens the qualifier", () => {
    expect(unstatedYears("Frontend engineer with 3 years of experience", source)).toEqual(["3 years"]);
    expect(unstatedYears("Frontend engineer with 3+ years of experience", source)).toEqual(["3+ years"]);
    expect(unstatedYears("Frontend engineer with over 3 years of experience", source)).toEqual(["over 3 years"]);
  });
  it("blocks a number of years the resume doesn't state (a rounded 2.9 included)", () => {
    expect(unstatedYears("Engineer with 3 years of experience", "engineer since 2024")).toEqual(["3 years"]);
    expect(unstatedYears("10 years of experience", "cgpa 8.9 / 10")).toEqual(["10 years"]);
    expect(unstatedYears("3 years of experience", "2.9 years of experience")).toEqual(["3 years"]);
  });
  it("keeps an exact claim the resume makes exactly", () => {
    expect(unstatedYears("2 years of Java", "2 years of experience in java")).toEqual([]);
    expect(unstatedYears("2+ years of Java", "2 years of experience in java")).toEqual(["2+ years"]);
  });
});

describe("never-invent blocks years claims (analysis and tailoring alike)", () => {
  const edit = (after: string) =>
    ({ op: "replace", target: { section: "summary", field: "summary" }, before: UI_ENGINEER_RESUME.summary!, after, reason: "" }) as const;
  it("'about 3 years' in the resume: '3 years' and '3+ years' are rejected as numbers", () => {
    for (const after of [
      "Frontend engineer with 3 years of experience building web apps for internal teams and customers.",
      "Frontend engineer with 3+ years of experience building web apps for internal teams and customers.",
    ]) {
      const result = checkNeverInvent(UI_ENGINEER_RESUME, edit(after));
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.reason).toBe("number");
    }
    expect(checkNeverInvent(UI_ENGINEER_RESUME, edit("Frontend engineer with about 3 years of experience building web apps for customers.")).ok).toBe(true);
  });
  it("a fresher's resume can't gain years", () => {
    const result = checkNeverInvent(sampleResume, {
      op: "replace",
      target: { section: "summary", field: "summary" },
      before: sampleResume.summary!,
      after: "Developer with 1 year of experience.",
      reason: "",
    });
    expect(result.ok).toBe(false);
  });
});
