import { z } from "zod";

/**
 * The student's style settings for a resume (`meta.style`): font, sizes,
 * spacing, margins, accent colour and date format. Every field is optional; a
 * missing field means the template's own value, so `{}` (or no `style`) is
 * "template defaults". Style is layout only: the AI never sees or edits it
 * (edits target content sections only, and `meta` is never sent to a model),
 * and import never sets it.
 *
 * Sizes are percentages of the template's values; the renderer
 * (`resolveSpec` in @jobtechuko/templates) applies the absolute floors (body
 * text never below 8pt, line height never below 1.2).
 */

/** Fonts the templates can embed (OFL, self-hosted; see packages/templates/fonts). */
export const RESUME_FONT_IDS = [
  "plus-jakarta-sans",
  "arimo",
  "carlito",
  "tinos",
  "inter",
  "lato",
  "source-serif-4",
] as const;
export const ResumeFontIdSchema = z.enum(RESUME_FONT_IDS);
export type ResumeFontId = z.output<typeof ResumeFontIdSchema>;

/**
 * Accent colours: section headings, rules and links only (body text stays
 * dark for ATS and print). Values live in @jobtechuko/templates (`ACCENT_COLORS`),
 * contrast-checked by `pnpm design:contrast`. No accent = the template's own.
 */
export const ACCENT_IDS = ["charcoal", "navy", "teal", "green", "maroon", "purple"] as const;
export const AccentIdSchema = z.enum(ACCENT_IDS);
export type AccentId = z.output<typeof AccentIdSchema>;

/** short: "Aug 2024"; numeric: "08/2024"; year: "2024". */
export const DATE_FORMATS = ["short", "numeric", "year"] as const;
export const DateFormatSchema = z.enum(DATE_FORMATS);
export type DateFormat = z.output<typeof DateFormatSchema>;

/** Where the name, headline and contact line sit. Missing = the template's own. */
export const HEADER_ALIGNS = ["left", "center"] as const;
export const HeaderAlignSchema = z.enum(HEADER_ALIGNS);
export type HeaderAlign = z.output<typeof HeaderAlignSchema>;

/** Slider limits, shared by the schema and the editor's controls. */
export const STYLE_LIMITS = Object.freeze({
  /** % of the template's body size. */
  bodySize: Object.freeze({ min: 90, max: 130, step: 5 }),
  /** % of the template's heading (and name) size. */
  headingSize: Object.freeze({ min: 90, max: 130, step: 5 }),
  /** % of the template's line height. */
  lineSpacing: Object.freeze({ min: 90, max: 120, step: 5 }),
  /** % of the template's space between sections and entries. */
  sectionSpacing: Object.freeze({ min: 50, max: 150, step: 10 }),
  /** Inches. */
  margin: Object.freeze({ min: 0.3, max: 1, step: 0.05 }),
});

const percent = (l: { min: number; max: number }) => z.number().int().min(l.min).max(l.max).optional();
const inches = z.number().min(STYLE_LIMITS.margin.min).max(STYLE_LIMITS.margin.max).optional();

export const ResumeStyleSchema = z.object({
  font: ResumeFontIdSchema.optional(),
  bodySize: percent(STYLE_LIMITS.bodySize),
  headingSize: percent(STYLE_LIMITS.headingSize),
  lineSpacing: percent(STYLE_LIMITS.lineSpacing),
  sectionSpacing: percent(STYLE_LIMITS.sectionSpacing),
  /** Left and right margins (inches). */
  marginX: inches,
  /** Top and bottom margins (inches). */
  marginY: inches,
  accent: AccentIdSchema.optional(),
  dateFormat: DateFormatSchema.optional(),
  headerAlign: HeaderAlignSchema.optional(),
});
export type ResumeStyle = z.output<typeof ResumeStyleSchema>;
