import { describe, expect, it } from "vitest";
import { UI_ENGINEER_EXTRACTION, UI_ENGINEER_RESUME } from "../fixtures/ui-engineer-job";
import { ResumeSchema } from "../schemas/resume";
import { jobTerms, matchJob, SCORE_VERSION } from "./match";
import { findTerm, resumePlaces, termAlternatives, textHasTerm } from "./terms";

const resume = ResumeSchema.parse(UI_ENGINEER_RESUME);
const match = () => matchJob(resume, UI_ENGINEER_EXTRACTION);
const termOf = (label: string) => match().terms.find((t) => t.term === label);

describe("scoring v4 on the UI Engineer case", () => {
  it("is version 4", () => expect(SCORE_VERSION).toBe(4));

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
