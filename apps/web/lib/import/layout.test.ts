import { expect, it } from "vitest";
import { createEmptyResume, ResumeSchema } from "@jobtechuko/shared";
import { getResumeSpec } from "@jobtechuko/templates";
import { buildPdf, jakeStylePdf, layoutPdf, scannedPdf, twoColumnPdf, resumeDocx } from "@/test/fixtures/import/fixtures";
import { extractResumeText } from "./extract";

it.each(["campus", "experienced", "numeric", "mixed"] as const)("detects %s layout without activating it", async kind => {
  const campus = kind === "campus";
  const { layout, text } = await extractResumeText(layoutPdf(kind));
  expect(text).toContain("Master of Computer Applications (MCA)");
  expect(text).toContain("+91-0000000000");
  if (!("profile" in layout)) throw Error(layout.reason);
  const { options, evidence, overall } = layout.profile;
  expect(options).toEqual({
    headerAlign: campus ? "center" : "left",
    contactOrder: campus ? ["phone", "email", "location", "links"] : ["email", "phone", "location", "links"],
    contactSeparator: campus ? "pipe" : kind === "numeric" ? "none" : "dot",
    sectionOrder: ["summary", "skills", "experience", "projects", "education"],
    sectionTitles: Object.fromEntries(["Summary", "Technical Skills", "Professional Experience", "Academic Projects", "Education"]
      .map((t, i) => [["summary", "skills", "experience", "projects", "education"][i],
        campus || (kind === "mixed" && i >= 2) ? t : t.toUpperCase()])),
    ...(kind === "mixed" ? {} : { headingCase: campus ? "title" : "upper" }),
    headingColor: campus ? "black" : "accent", headingWeight: "bold", headingRule: campus,
    accent: campus ? "charcoal" : "navy", font: kind === "numeric" ? "tinos" : "arimo",
    entryLayout: campus ? "company-first" : "role-first", projectTech: campus ? "inline" : "line",
    skillsLayout: campus ? "rows" : "list", datePosition: campus ? "right" : "inline",
    dateFormat: campus ? "short" : kind === "numeric" ? "numeric" : "year",
  });
  if (kind === "mixed") expect(evidence.headingCase).toEqual({ confidence: .6, reason: "inconsistent" });
  expect(overall).toBeGreaterThan(.75);
  const resume = createEmptyResume({ fullName: "Demo Student", email: "demo@example.test" });
  const restored = ResumeSchema.parse({ ...resume, meta: { ...resume.meta, style: { originalLayout: layout.profile } } });
  expect(restored.meta.style?.originalLayout).toEqual(layout.profile);
  expect(getResumeSpec(restored)).toEqual(getResumeSpec(resume));
});

it("returns explicit reasons without a profile", async () => {
  expect((await extractResumeText(twoColumnPdf())).layout).toEqual({ reason: "two_column" });
  expect((await extractResumeText(scannedPdf())).layout).toEqual({ reason: "scanned" });
  expect((await extractResumeText(await resumeDocx())).layout).toEqual({ reason: "docx" });
});

it("rejects columns even when the baselines on the two sides differ", async () => {
  const texts = ["Summary", "Education"].flatMap((title, column) =>
    [title, ...Array<string>(6).fill("Synthetic campus project and internship details")].map((text, i) =>
      ({ text, x: 40 + 260 * column, y: 800 - i * 16 - column * 7 })));
  expect((await extractResumeText(buildPdf([{ texts }]))).layout).toEqual({ reason: "two_column" });
});

it("leaves missing properties out rather than inventing default values", async () => {
  const texts = ["Summary", "Education", ...Array<string>(6).fill("Synthetic campus project and internship details for the placement portal")]
    .map((text, i) => ({ x: 40, y: 780 - i * 20, text }));
  const { layout } = await extractResumeText(buildPdf([{ texts }]));
  if (!("profile" in layout)) throw Error(layout.reason);
  expect(layout.profile.options).not.toHaveProperty("dateFormat");
  expect(layout.profile.evidence.dateFormat).toEqual({ confidence: 0, reason: "missing" });
  expect(layout.profile.overall).toBeLessThan(.75);
});

it("reads a Jake-style PDF with small caps, rules and right-aligned dates", async () => {
  const { layout } = await extractResumeText(jakeStylePdf());
  if (!("profile" in layout)) throw Error(layout.reason);
  expect(layout.profile.options).toEqual({
    headerAlign: "center",
    contactOrder: ["phone", "email", "links", "location"],
    contactSeparator: "pipe",
    sectionOrder: ["education", "experience", "projects", "skills"],
    sectionTitles: { education: "EDUCATION", experience: "EXPERIENCE", projects: "PROJECTS", skills: "TECHNICAL SKILLS" },
    headingCase: "upper", headingRule: true, headingColor: "black", accent: "charcoal",
    font: "tinos", entryLayout: "role-first", datePosition: "right", dateFormat: "short",
    projectTech: "inline", skillsLayout: "rows",
  });
  // Regular small caps cannot be expressed by the renderer's semibold/bold setting.
  expect(layout.profile.evidence.headingWeight).toEqual({ confidence: 0, reason: "unsupported" });
});
