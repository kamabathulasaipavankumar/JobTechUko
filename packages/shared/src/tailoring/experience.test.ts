import { describe, expect, it } from "vitest";
import { experiencedResume } from "../fixtures/experienced-resume";
import { ResumeSchema, type Experience, type Resume } from "../schemas/resume";
import { checkExperience, experienceLine, resumeExperience } from "./experience";

const NOW = new Date(2026, 11, 15); // December 2026

function withRole(type: Experience["type"]): Resume {
  const resume = ResumeSchema.parse(experiencedResume);
  // Two years exactly: July 2021 to June 2023.
  return { ...resume, experience: [{ ...resume.experience[1]!, type }] };
}

describe("the years check uses each entry's chosen type of work", () => {
  it.each(["full_time", "part_time", "freelance"] as const)("%s counts in full", (type) => {
    const years = resumeExperience(withRole(type), NOW);
    expect(years).toEqual({ work: 2, internships: 0 });
    expect(checkExperience({ minYears: 2, area: null }, years).met).toBe(true);
  });

  it.each(["internship", "apprenticeship"] as const)("%s counts half", (type) => {
    const years = resumeExperience(withRole(type), NOW);
    expect(years).toEqual({ work: 0, internships: 2 });
    const check = checkExperience({ minYears: 2, area: null }, years);
    expect(check.years).toBe(1);
    expect(check.met).toBe(false);
    expect(experienceLine(check)).toContain("counted as half");
  });

  it("volunteering isn't counted", () => {
    expect(resumeExperience(withRole("volunteer"), NOW)).toEqual({ work: 0, internships: 0 });
  });

  it("counts the fictional experienced resume's two full-time jobs as work", () => {
    const years = resumeExperience(ResumeSchema.parse(experiencedResume), NOW);
    expect(years.internships).toBe(0);
    expect(years.work).toBeGreaterThan(5);
  });
});
