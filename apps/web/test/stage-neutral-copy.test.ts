import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ATS_RULE_HELP, IMPORT_MAX_PDF_PAGES, PRODUCT_TAGLINE } from "@jobtechuko/shared";
import { describe, expect, it } from "vitest";
import { SECTION_INTRO } from "@/components/editor/sections";
import { IMPORT_ERROR_MESSAGE } from "@/lib/import/errors";

/**
 * Job switchers P1 (docs/job-switchers.md): copy that every visitor reads speaks to
 * students, freshers and people who have worked. Wording for a first resume stays
 * only where the user chose it ("First resume (student or fresher)").
 */
const read = (file: string) => readFileSync(join(__dirname, "..", file), "utf8");

describe("stage-neutral copy", () => {
  it.each([
    ["app/layout.tsx", /AI resume builder for freshers|final-year students and freshers/],
    ["app/(marketing)/page.tsx", /final-year students and freshers|made for freshers/],
    ["app/opengraph-image.tsx", /Land your first job|final-year students and freshers|Free for students/],
    ["app/(auth)/signup/page.tsx", /final-year students and freshers|build your first resume/],
    ["app/(app)/dashboard/intent-banner.tsx", /build your first resume/],
    ["app/(app)/dashboard/overview.tsx", /first job-ready resume|build your first resume|Fill in education, projects and skills/],
    ["app/(app)/dashboard/new-resume-button.tsx", /Create your first resume|Create blank/],
    ["components/landing/hero-tool-card.tsx", /start with your education and projects/],
    ["components/onboarding/onboarding-tour.tsx", /Make one per role or company/],
    ["components/onboarding/workspace-tour.tsx", /how well tracking systems can read your resume\. It/],
    ["components/editor/section-forms/education-form.tsx", /usually expect all three/],
    ["components/editor/section-forms/experience-form.tsx", /type: "internship"|Developer Intern|Internships count!/],
    ["components/editor/section-forms/projects-form.tsx", /placement-cell portal|a fresher's strongest/],
    ["components/editor/section-forms/simple-forms.tsx", /placement-cell volunteer/],
    ["components/editor/resume-preview-pane.tsx", /fresher resumes/],
    ["components/editor/resume-editor.tsx", /Try removing older items/],
    ["components/tailor/match-result.tsx", /Internships count half\.</],
  ])("%s has no fresher-only wording left", (file, old) => {
    expect(read(file)).not.toMatch(old);
  });

  it("says the social card is free without implying a paid plan", () => {
    expect(read("app/opengraph-image.tsx")).toContain("Free · No card required");
  });

  it("states the tagline for first and later jobs", () => {
    expect(PRODUCT_TAGLINE).toBe("Your next job starts with an honest resume");
  });

  it("makes earlier education optional and projects about any work", () => {
    expect(SECTION_INTRO.education).toMatch(/highest qualification/);
    expect(SECTION_INTRO.education).not.toMatch(/Include your degree, Class XII and Class X/);
    expect(SECTION_INTRO.experience).toMatch(/^Jobs, internships/);
    expect(SECTION_INTRO.projects).not.toMatch(/fresher/i);
  });

  it("says which import limit failed, not how long a resume should be", () => {
    expect(IMPORT_ERROR_MESSAGE.too_many_pages).toContain(`more than ${IMPORT_MAX_PDF_PAGES} pages, the most we can read`);
    expect(IMPORT_ERROR_MESSAGE.too_many_pages).not.toMatch(/1–2 pages/);
    expect(IMPORT_ERROR_MESSAGE.text_too_long).toContain("30,000 characters");
  });

  it("keeps ATS help free of fresher-only advice (points are unchanged)", () => {
    for (const [rule, help] of Object.entries(ATS_RULE_HELP)) {
      // These two name freshers and then say what changes with work experience.
      if (rule === "education-score" || rule === "length-over") continue;
      expect(help, rule).not.toMatch(/fresher/i);
    }
    expect(ATS_RULE_HELP["education-score"]).toMatch(/optional/);
    expect(ATS_RULE_HELP["length-over"]).toMatch(/two is fine/);
  });
});
