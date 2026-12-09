import type { DateFormat, ResumeFontId, TemplateId } from "@jobtechuko/shared";

/**
 * Paper colors of a template. Deliberately NOT the app's theme tokens: the page
 * must look identical in dark mode and in the PDF. `pnpm design:contrast`
 * checks every `<NAME>_PAPER` (ink/muted/accent on paper, bandInk on band).
 *
 * Declare palettes with Object.freeze (see CLAUDE.md "Production-only bugs").
 */
export type TemplatePaper = {
  readonly paper: string;
  readonly ink: string;
  readonly muted: string;
  readonly accent: string;
  readonly rule: string;
  /** Header band background ("band" header only). */
  readonly band?: string;
  /** Text on the header band. */
  readonly bandInk?: string;
};

/**
 * Everything that makes a template look the way it does. The HTML preview and
 * the PDF both render `ResumeDocument` from this one object, so they can't drift.
 * All lengths are in PDF points (1pt = 4/3 CSS px; A4 = 595.28 × 841.89pt).
 */
export type TemplateSpec = {
  readonly id: TemplateId;
  readonly label: string;
  /** One line for the template picker. */
  readonly description: string;
  readonly paper: TemplatePaper;
  readonly page: { readonly paddingX: number; readonly paddingY: number };
  readonly font: {
    readonly body: number;
    readonly lineHeight: number;
    readonly meta: number;
    /** Font (fonts.ts): embedded in the PDF, loaded by the preview. */
    readonly family: ResumeFontId;
  };
  readonly gap: {
    /** Between sections. */
    readonly section: number;
    /** Between the heading and the entries of a section, and between entries. */
    readonly entry: number;
    /** Inside an entry (title row, details, bullets). */
    readonly line: number;
  };
  readonly header: {
    /** plain: stacked on the paper; band: full-width colored band; rule: plain with a rule below. */
    readonly variant: "plain" | "band" | "rule";
    readonly nameSize: number;
    readonly headlineSize: number;
    /** Space below the header (rule/band) before the first section. */
    readonly paddingBottom: number;
    /** Contact items: "gap" uses spacing, "separator" prints " | " between items. */
    readonly contact: "gap" | "separator";
    /** Name, headline and contact line: left-aligned or centred (`meta.style.headerAlign` overrides). */
    readonly align: "left" | "center";
  };
  readonly heading: {
    /** rule: line under the title; bar: accent bar on the left; plain: title only. */
    readonly variant: "rule" | "bar" | "plain";
    readonly size: number;
    /** At most 8% of `size`, or PDF text extraction splits the letters ("S U M M A R Y"; tested). */
    readonly letterSpacing: number;
    /** "accent" | "ink" | "muted" (paper color key). */
    readonly color: "accent" | "ink" | "muted";
  };
  /** lines: one group per line; inline: groups run together, separated by " | ". */
  readonly skills: "lines" | "inline";
  readonly bullet: string;
  /** How dates print ("Aug 2024", "08/2024", "2024"). */
  readonly dateFormat: DateFormat;
};

/** Points → CSS px (96 dpi). */
export const PT_TO_PX = 4 / 3;

/** A4 height in PDF points (react-pdf's "A4" is 595.28 × 841.89pt). */
export const A4_HEIGHT_PT = 841.89;
