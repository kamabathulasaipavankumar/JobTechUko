import { describe, expect, it } from "vitest";
import { applyResumeEdits } from "../edits/apply";
import { hashResumeContent, hashResumeLayout } from "../edits/fingerprint";
import { EDITABLE_SECTIONS, ResumeEditSchema } from "../edits/schema";
import { sampleResume } from "../fixtures/sample-resume";
import { formatDateRange, formatPartialDate } from "../format/resume-format";
import { ImportDraftSchema } from "../import/draft";
import { draftToResume } from "../import/map";
import { ResumeSchema, SectionKeySchema, type Resume } from "./resume";
import { CONTACT_ITEMS, LAYOUT_OPTIONS_VERSION, ResumeStyleSchema, SECTION_TITLE_MAX, STYLE_LIMITS, TITLED_SECTIONS } from "./style";

const withStyle = (style: unknown) => ResumeSchema.safeParse({ ...sampleResume, meta: { style } });

describe("meta.style", () => {
  it("is optional, and an empty style is valid (template defaults)", () => {
    expect(ResumeSchema.parse(sampleResume).meta.style).toBeUndefined();
    expect(withStyle({}).success).toBe(true);
  });

  it("accepts every setting at its limits", () => {
    const max = {
      font: "source-serif-4",
      bodySize: STYLE_LIMITS.bodySize.max,
      headingSize: STYLE_LIMITS.headingSize.min,
      lineSpacing: STYLE_LIMITS.lineSpacing.max,
      sectionSpacing: STYLE_LIMITS.sectionSpacing.min,
      marginX: STYLE_LIMITS.margin.min,
      marginY: STYLE_LIMITS.margin.max,
      accent: "charcoal",
      dateFormat: "numeric",
    };
    const parsed = withStyle(max);
    expect(parsed.success && parsed.data.meta.style).toEqual(max);
  });

  it.each([
    { bodySize: 89 },
    { bodySize: 131 },
    { bodySize: 100.5 },
    { lineSpacing: 121 },
    { sectionSpacing: 40 },
    { marginX: 0.25 },
    { marginY: 1.1 },
    { font: "Comic Sans" },
    { accent: "#ff0000" },
    { dateFormat: "dd/mm/yyyy" },
  ])("rejects %o", (style) => {
    expect(withStyle(style).success).toBe(false);
  });

  it("header alignment: left or center only", () => {
    expect(withStyle({ headerAlign: "left" }).success).toBe(true);
    expect(withStyle({ headerAlign: "center" }).success).toBe(true);
    expect(withStyle({ headerAlign: "right" }).success).toBe(false);
    expect(withStyle({ headerAlign: "CENTER" }).success).toBe(false);
  });

  it("drops unknown keys", () => {
    expect(ResumeStyleSchema.parse({ font: "arimo", color: "red" })).toEqual({ font: "arimo" });
  });
});

describe("AI and import never touch style", () => {
  it("edit targets are content sections only: no meta", () => {
    expect(EDITABLE_SECTIONS).not.toContain("meta");
    for (const section of ["meta", "style", "templateId"]) {
      const edit = { id: "e1", op: "replace", target: { section, field: "style" }, before: "", after: "x", reason: "r" };
      expect(ResumeEditSchema.safeParse(edit).success).toBe(false);
    }
  });

  it("applying edits never changes meta (style included)", () => {
    const styled = ResumeSchema.parse({ ...sampleResume, meta: { style: { font: "tinos", accent: "navy" } } });
    const result = applyResumeEdits(styled, [
      { id: "e1", op: "replace", target: { section: "summary", field: "summary" }, before: styled.summary ?? "", after: "New summary.", reason: "r" },
    ]);
    expect(result.ok && result.resume.meta).toEqual(styled.meta);
  });

  it("import sets no style, even when the model returns one", () => {
    const draft = ImportDraftSchema.parse({
      personal: { fullName: "Asha Rao", email: "asha@example.com" },
      meta: { style: { font: "lato" } },
      style: { font: "lato" },
    });
    const { resume } = draftToResume(draft, { newId: () => "id" });
    expect(resume.meta.style).toBeUndefined();
  });
});

describe("date formats", () => {
  it("formats a month in each format", () => {
    expect(formatPartialDate("2024-08")).toBe("Aug 2024");
    expect(formatPartialDate("2024-08", "numeric")).toBe("08/2024");
    expect(formatPartialDate("2024-08-15", "year")).toBe("2024");
    expect(formatPartialDate("2024", "numeric")).toBe("2024");
  });

  it("prints a range once when both ends read the same", () => {
    expect(formatDateRange({ start: "2025-05", end: "2025-07" }, "year")).toBe("2025");
    expect(formatDateRange({ start: "2025-05", end: "2025-07" }, "numeric")).toBe("05/2025 – 07/2025");
    expect(formatDateRange({ start: "2022-08", current: true }, "year")).toBe("2022 – Present");
  });
});

describe("hashResumeLayout", () => {
  const base: Resume = ResumeSchema.parse(sampleResume);

  it("changes with style, template, section order and layout version; content hash ignores style", () => {
    const styled: Resume = { ...base, meta: { ...base.meta, style: { bodySize: 110 } } };
    const key = hashResumeLayout(base, 1);
    expect(hashResumeLayout(styled, 1)).not.toBe(key);
    expect(hashResumeLayout({ ...base, meta: { ...base.meta, templateId: "compact" } }, 1)).not.toBe(key);
    expect(hashResumeLayout({ ...base, meta: { ...base.meta, sectionOrder: [...base.meta.sectionOrder].reverse() } }, 1)).not.toBe(key);
    expect(hashResumeLayout(base, 2)).not.toBe(key);
    expect(hashResumeContent(styled)).toBe(hashResumeContent(base));
  });

  it("is stable across key order and equal copies", () => {
    const copy = JSON.parse(JSON.stringify(base)) as Resume;
    expect(hashResumeLayout(copy, 1)).toBe(hashResumeLayout(base, 1));
  });
});

describe("meta.style.layout (Advanced layout)", () => {
  const withLayout = (layout: unknown) => withStyle({ layout });

  it("is optional; empty, versioned and every option are valid", () => {
    expect(withLayout({}).success).toBe(true);
    expect(withLayout({ v: LAYOUT_OPTIONS_VERSION }).success).toBe(true);
    const all = {
      v: 1,
      contactSeparator: "pipe",
      contactOrder: ["links", "email", "phone", "location"],
      headingCase: "title",
      headingWeight: "semibold",
      headingColor: "black",
      headingRule: false,
      sectionTitles: { skills: "Technical Skills", positionsOfResponsibility: "Leadership" },
      entryLayout: "company-first",
      projectTech: "inline",
      projectOrg: "right",
      skillsLayout: "list",
      datePosition: "inline",
    };
    expect(withLayout(all).success).toBe(true);
    expect(ResumeStyleSchema.parse({ layout: all }).layout).toEqual(all);
  });

  it("rejects unknown values and a future version", () => {
    expect(withLayout({ v: 2 }).success).toBe(false);
    expect(withLayout({ contactSeparator: "/" }).success).toBe(false);
    expect(withLayout({ entryLayout: "two-column" }).success).toBe(false);
    expect(withLayout({ skillsLayout: "table" }).success).toBe(false);
  });

  it("contact order holds each of the four items once", () => {
    expect(withLayout({ contactOrder: ["email", "email", "phone", "links"] }).success).toBe(false);
    expect(withLayout({ contactOrder: ["email", "phone", "links"] }).success).toBe(false);
    expect(withLayout({ contactOrder: [...CONTACT_ITEMS] }).success).toBe(true);
  });

  it("section titles: any section, one short line with letters, no brackets", () => {
    expect([...TITLED_SECTIONS]).toEqual(SectionKeySchema.options);
    expect(withLayout({ sectionTitles: { skills: "  Technical Skills  " } }).success).toBe(true);
    expect(ResumeStyleSchema.parse({ layout: { sectionTitles: { skills: "  Technical Skills  " } } }).layout?.sectionTitles?.skills).toBe("Technical Skills");
    for (const bad of ["", "   ", "x".repeat(SECTION_TITLE_MAX + 1), "[Skills]", "123", "Skills\nand more"]) {
      expect(withLayout({ sectionTitles: { skills: bad } }).success, bad).toBe(false);
    }
    expect(withLayout({ sectionTitles: { personal: "Me" } }).success).toBe(false);
  });

  it("changes the layout hash, never the content hash (an analysis isn't outdated by layout)", () => {
    const base = ResumeSchema.parse(sampleResume);
    const laid = ResumeSchema.parse({ ...sampleResume, meta: { style: { layout: { datePosition: "inline" } } } });
    expect(hashResumeLayout(laid, 2)).not.toBe(hashResumeLayout(base, 2));
    expect(hashResumeContent(laid)).toBe(hashResumeContent(base));
  });

  it("AI edits never touch it", () => {
    const laid = ResumeSchema.parse({ ...sampleResume, meta: { style: { layout: { skillsLayout: "list" } } } });
    const edit = ResumeEditSchema.parse({
      id: "e1",
      op: "replace",
      target: { section: "summary", field: "summary" },
      before: laid.summary,
      after: "A short new summary for the test.",
      reason: "test",
    });
    const result = applyResumeEdits(laid, [edit]);
    expect(result.ok && result.resume.meta.style).toEqual(laid.meta.style);
  });
});
