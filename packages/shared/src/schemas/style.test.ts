import { describe, expect, it } from "vitest";
import { applyResumeEdits } from "../edits/apply";
import { hashResumeContent, hashResumeLayout } from "../edits/fingerprint";
import { EDITABLE_SECTIONS, ResumeEditSchema } from "../edits/schema";
import { sampleResume } from "../fixtures/sample-resume";
import { formatDateRange, formatPartialDate } from "../format/resume-format";
import { ImportDraftSchema } from "../import/draft";
import { draftToResume } from "../import/map";
import { ResumeSchema, type Resume } from "./resume";
import { ResumeStyleSchema, STYLE_LIMITS } from "./style";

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
