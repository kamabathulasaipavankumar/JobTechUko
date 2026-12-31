import { expect, it } from "vitest";
import { createEmptyResume, ResumeSchema } from "@jobtechuko/shared";
import { getResumeSpec } from "@jobtechuko/templates";
import { buildPdf, jakeStylePdf, layoutPdf, scannedPdf, twoColumnPdf, resumeDocx, wordExportPdf } from "@/test/fixtures/import/fixtures";
import { extractResumeText } from "./extract";
import { fontClass, fontFamilyKey } from "./layout";

it.each(["campus", "experienced", "numeric", "mixed"] as const)("detects %s layout without activating it", async kind => {
  const campus = kind === "campus";
  const { layout, text } = await extractResumeText(layoutPdf(kind));
  expect(text).toContain("Master of Business Administration (MBA)");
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

it("maps subset-prefixed and styled names of bundled fonts to themselves, family first", () => {
  for (const [name, id] of [
    ["ABCDEF+Lato-Bold", "lato"], ["QWERTY+Lato-Regular", "lato"], ["Lato-BoldItalic", "lato"], ["Lato", "lato"],
    ["ABCDEF+Inter-SemiBold", "inter"], ["XINTER+Inter-Regular", "inter"], ["Inter,Bold", "inter"],
    ["ABCDEF+Arimo-Bold", "arimo"], ["CALIBR+Arimo", "arimo"], ["ABCDEF+Carlito", "carlito"],
    ["ABCDEF+Tinos-Italic", "tinos"], ["ABCDEF+SourceSerif4-Regular", "source-serif-4"], ["PlusJakartaSans-ExtraBold", "plus-jakarta-sans"],
  ] as const) expect([name, fontClass(name)]).toEqual([name, id]);
  expect(fontFamilyKey("ABCDEF+Lato-Bold")).toBe("lato");
  expect(fontFamilyKey("TimesNewRomanPSMT")).toBe("timesnew");
});

it("falls back to a similar bundled font only when the family isn't bundled", () => {
  for (const [name, id] of [
    ["ABCDEF+Calibri-Bold", "carlito"], ["TimesNewRomanPS-BoldMT", "tinos"], ["Arial,Bold", "arimo"], ["Helvetica", "arimo"],
    ["ABCDEF+Georgia", "source-serif-4"], ["ABCDEF+Roboto-Regular", "inter"],
  ] as const) expect([name, fontClass(name)]).toEqual([name, id]);
  expect(fontClass("ABCDEF+ZapfDingbats")).toBeUndefined();
  expect(fontClass("")).toBeUndefined();
});

it("reads the text's font, not the bullet's, in a Word-style export", async () => {
  for (const [body, bold, id] of [
    ["ABCDEF+Lato-Regular", "ABCDEF+Lato-Bold", "lato"],
    ["ABCDEF+Inter-Regular", "ABCDEF+Inter-Bold", "inter"],
    ["ABCDEF+Arimo", "ABCDEF+Arimo-Bold", "arimo"],
  ] as const) {
    const { layout } = await extractResumeText(wordExportPdf({ body, bold }));
    if (!("profile" in layout)) throw Error(layout.reason);
    expect([body, layout.profile.options.font]).toEqual([body, id]);
  }
});

it("reads the date format from month dates; year-only Education and Certifications don't conflict", async () => {
  const { layout } = await extractResumeText(wordExportPdf());
  if (!("profile" in layout)) throw Error(layout.reason);
  expect(layout.profile.options.dateFormat).toBe("short");
  expect(layout.profile.evidence.dateFormat).toEqual({ confidence: 1 });
});

it("marks the date format inconsistent only when month styles really conflict", async () => {
  // "Nov 2025 – Present" (Experience) vs "05/2025 – 07/2025" (Projects).
  const { layout } = await extractResumeText(wordExportPdf({ numericProject: true }));
  if (!("profile" in layout)) throw Error(layout.reason);
  expect(layout.profile.options).not.toHaveProperty("dateFormat");
  expect(layout.profile.evidence.dateFormat).toEqual({ confidence: .5, reason: "inconsistent" });
});
