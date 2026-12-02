import { describe, expect, it } from "vitest";
import { sampleResume } from "../fixtures/sample-resume";
import { ResumeSchema, type Resume } from "../schemas/resume";
import {
  displayUrl,
  educationTitle,
  formatDateRange,
  formatPartialDate,
  formatScore,
  isSectionEmpty,
  orderedSections,
  pdfFileName,
} from "./resume-format";

describe("formatPartialDate", () => {
  it.each([
    ["2022-08", "Aug 2022"],
    ["2024-04-15", "Apr 2024"],
    ["2022", "2022"],
    [undefined, ""],
    ["", ""],
  ])("%j → %j", (input, expected) => {
    expect(formatPartialDate(input)).toBe(expected);
  });
});

describe("formatDateRange", () => {
  it("start – Present when current", () => {
    expect(formatDateRange({ start: "2022-08", current: true })).toBe("Aug 2022 – Present");
  });
  it("start – end", () => {
    expect(formatDateRange({ start: "2025-05", end: "2025-07", current: false })).toBe("May 2025 – Jul 2025");
  });
  it("collapses identical start/end", () => {
    expect(formatDateRange({ start: "2025-05", end: "2025-05", current: false })).toBe("May 2025");
  });
  it("end only (Class X/XII year of passing)", () => {
    expect(formatDateRange({ end: "2022", current: false })).toBe("2022");
  });
  it("empty", () => {
    expect(formatDateRange(undefined)).toBe("");
    expect(formatDateRange({ current: false })).toBe("");
  });
  // C6: "current" without a start must not print a bare "Present".
  it("current without a start renders nothing", () => {
    expect(formatDateRange({ current: true })).toBe("");
  });
});

describe("formatScore", () => {
  it("formats every score type", () => {
    expect(formatScore({ type: "cgpa", value: 8.6, outOf: 10 })).toBe("CGPA 8.6/10");
    expect(formatScore({ type: "percentage", value: 92.4 })).toBe("92.4%");
    expect(formatScore({ type: "grade", value: "A1" })).toBe("Grade A1");
    expect(formatScore(undefined)).toBe("");
  });
});

describe("educationTitle / displayUrl", () => {
  const resume = ResumeSchema.parse(sampleResume);
  it("uses degree + field for degrees and the level label for school", () => {
    expect(educationTitle(resume.education[0]!)).toBe("B.Tech, Computer Science and Engineering");
    expect(educationTitle(resume.education[1]!)).toBe("Class XII");
  });
  it("strips protocol, www and trailing slashes", () => {
    expect(displayUrl("https://www.github.com/a/")).toBe("github.com/a");
    expect(displayUrl("http://linkedin.com/in/x")).toBe("linkedin.com/in/x");
  });
});

describe("orderedSections", () => {
  const base: Resume = ResumeSchema.parse(sampleResume);

  it("follows meta.sectionOrder and skips empty sections", () => {
    expect(orderedSections(base)).toEqual([
      "summary",
      "education",
      "experience",
      "projects",
      "skills",
      "certifications",
      "positionsOfResponsibility",
      "languages",
    ]);
  });

  it("ignores duplicates and omitted sections; empty summary is skipped", () => {
    const custom: Resume = {
      ...base,
      summary: "   ",
      meta: {
        ...base.meta,
        sectionOrder: ["projects", "summary", "education", "projects", "skills", "experience"],
      },
    };
    expect(isSectionEmpty(custom, "summary")).toBe(true);
    expect(orderedSections(custom)).toEqual(["projects", "education", "skills", "experience"]);
  });
});

describe("pdfFileName", () => {
  it.each([
    ["Priya Sharma", "Priya_Sharma_Resume.pdf"],
    ["  Ananya   Iyer ", "Ananya_Iyer_Resume.pdf"],
    ["José Müller", "Jose_Muller_Resume.pdf"],
    [`R. "K" O'Neil/..\\`, "R_K_O_Neil_Resume.pdf"],
    ["प्रिया", "Resume.pdf"],
    ["", "Resume.pdf"],
    [undefined, "Resume.pdf"],
  ])("%j → %s", (name, expected) => {
    expect(pdfFileName(name)).toBe(expected);
  });
  it("caps the length", () => {
    expect(pdfFileName("a".repeat(200)).length).toBeLessThanOrEqual(60 + "_Resume.pdf".length);
  });
});
