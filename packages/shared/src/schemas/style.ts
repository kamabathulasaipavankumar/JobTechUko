import { z } from "zod";

/**
 * The student's style settings for a resume (`meta.style`): font, sizes,
 * spacing, margins, accent colour and date format. Every field is optional; a
 * missing field means the template's own value, so `{}` (or no `style`) is
 * "template defaults". Style is layout only: the AI never sees or edits it
 * (edits target content sections only, and `meta` is never sent to a model),
 * and import only records inactive originalLayout metadata.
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

/**
 * Renderer layout options ("Advanced layout"), `meta.style.layout`. Like the
 * rest of `style`, every field is optional and a missing one means the
 * template's own choice, so a resume saved before these options existed
 * renders exactly as it did (regression snapshots in @jobtechuko/templates).
 *
 * `v` versions the MEANING of these fields: a change that would make a stored
 * value look different bumps it and adds an upgrade step (schemas/upgrade.ts).
 */
export const LAYOUT_OPTIONS_VERSION = 1;

/** Contact items in the header, in the default order. */
export const CONTACT_ITEMS = ["email", "phone", "location", "links"] as const;
export const ContactItemSchema = z.enum(CONTACT_ITEMS);
export type ContactItem = z.output<typeof ContactItemSchema>;

/** none: spacing only; dot: " · "; pipe: " | ". */
export const CONTACT_SEPARATORS = ["none", "dot", "pipe"] as const;
export const HEADING_CASES = ["upper", "title"] as const;
export const HEADING_WEIGHTS = ["semibold", "bold"] as const;
/** accent: the accent colour; black: the body's ink. */
export const HEADING_COLORS = ["accent", "black"] as const;
/** role-first: "Role — Company" + date; company-first: Company + location (right), then italic Role + dates (right). */
export const ENTRY_LAYOUTS = ["role-first", "company-first"] as const;
/** line: "Tech: …" on its own line; inline: "Name | tech, tech" with the tech in italics. */
export const PROJECT_TECH = ["line", "inline"] as const;
/** title: "Name · Organization"; right: the organization on the right of the title row. */
export const PROJECT_ORG = ["title", "right"] as const;
/** rows: one "Label: items" row per group; list: every skill in one comma-separated list. */
export const SKILLS_LAYOUTS = ["rows", "list"] as const;
/** right: dates right-aligned on the title row; inline: after the title (" · Aug 2024 – Present"). */
export const DATE_POSITIONS = ["right", "inline"] as const;

/** Sections whose title the student may rename (every section key; a test keeps it equal to SectionKeySchema). */
export const TITLED_SECTIONS = [
  "summary",
  "education",
  "experience",
  "projects",
  "skills",
  "certifications",
  "achievements",
  "positionsOfResponsibility",
  "extracurriculars",
  "languages",
] as const;
export const SECTION_TITLE_MAX = 40;

/** A section's own title ("Technical Skills"): one line, a letter in it, no "[ ]" (that reads as a blank to fill). */
export const SectionTitleSchema = z
  .string()
  .trim()
  .min(1)
  .max(SECTION_TITLE_MAX, `Keep it under ${SECTION_TITLE_MAX} characters.`)
  .refine((t) => /\p{L}/u.test(t) && !/[[\]\n\r]/.test(t), "Use letters, without brackets.");

export const ResumeLayoutSchema = z.object({
  v: z.literal(LAYOUT_OPTIONS_VERSION).optional(),
  contactSeparator: z.enum(CONTACT_SEPARATORS).optional(),
  /** All four items, each once. */
  contactOrder: z
    .array(ContactItemSchema)
    .length(CONTACT_ITEMS.length)
    .refine((order) => new Set(order).size === order.length, "Each contact item once.")
    .optional(),
  headingCase: z.enum(HEADING_CASES).optional(),
  headingWeight: z.enum(HEADING_WEIGHTS).optional(),
  headingColor: z.enum(HEADING_COLORS).optional(),
  headingRule: z.boolean().optional(),
  sectionTitles: z.partialRecord(z.enum(TITLED_SECTIONS), SectionTitleSchema).optional(),
  entryLayout: z.enum(ENTRY_LAYOUTS).optional(),
  projectTech: z.enum(PROJECT_TECH).optional(),
  projectOrg: z.enum(PROJECT_ORG).optional(),
  skillsLayout: z.enum(SKILLS_LAYOUTS).optional(),
  datePosition: z.enum(DATE_POSITIONS).optional(),
});
export type ResumeLayout = z.output<typeof ResumeLayoutSchema>;

const percent = (l: { min: number; max: number }) => z.number().int().min(l.min).max(l.max).optional();
const inches = z.number().min(STYLE_LIMITS.margin.min).max(STYLE_LIMITS.margin.max).optional();

/** Observations only. These options never participate in active template resolution. */
const OriginalOptions = ResumeLayoutSchema.omit({ v: true, projectOrg: true }).extend({
  sectionOrder: z.array(z.enum(TITLED_SECTIONS)).min(1).max(TITLED_SECTIONS.length)
    .refine(keys => new Set(keys).size === keys.length).optional(),
  font: ResumeFontIdSchema.optional(),
  headerAlign: HeaderAlignSchema.optional(),
  dateFormat: DateFormatSchema.optional(),
  accent: AccentIdSchema.optional(),
});
/** Every property the layout detector reports on (each has evidence, set or not). */
export const ORIGINAL_LAYOUT_KEYS = OriginalOptions.keyof().options;
export type OriginalLayoutOptions = z.output<typeof OriginalOptions>;
const confidence = z.number().min(0).max(1);
export const ORIGINAL_LAYOUT_THRESHOLD = 0.75;
export const OriginalLayoutSchema = z.object({
  v: z.literal(1),
  overall: confidence,
  options: OriginalOptions,
  evidence: z.record(OriginalOptions.keyof(), z.object({
    confidence,
    reason: z.enum(["missing", "inconsistent", "unsupported", "ambiguous"]).optional(),
  })),
}).refine(({ options, evidence }) => OriginalOptions.keyof().options.every(key =>
  evidence[key].confidence >= ORIGINAL_LAYOUT_THRESHOLD
    ? options[key] !== undefined && !evidence[key].reason
    : options[key] === undefined && !!evidence[key].reason));
export type OriginalLayout = z.output<typeof OriginalLayoutSchema>;

export const ResumeStyleSchema = z.object({
  originalLayout: OriginalLayoutSchema.optional(),
  /**
   * "Your original layout" is the chosen template: the profile's detected
   * options apply on top of First Step (`effectiveStyle`). Without a profile it
   * does nothing. Switching template clears it; the profile itself stays.
   */
  useOriginalLayout: z.boolean().optional(),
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
  /** Advanced layout (`ResumeLayoutSchema`). */
  layout: ResumeLayoutSchema.optional(),
});
export type ResumeStyle = z.output<typeof ResumeStyleSchema>;
