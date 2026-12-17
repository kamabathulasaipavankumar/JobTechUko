import { effectiveStyle, type AccentId, type ResumeLayout, type ResumeStyle } from "@jobtechuko/shared";
import type { TemplateSpec } from "./spec";

/**
 * Renderer version in the layout key (`hashResumeLayout` in @jobtechuko/shared)
 * of a resume that uses no Advanced layout option: page breaks measured under
 * another version are never reused. Still 1: layout options left the default
 * rendering identical (regression.test.tsx), so stored breaks stay valid.
 * Bump it, and `LAYOUT_VERSION_WITH_OPTIONS`, when a layout change makes
 * blocks a different height (fonts, spacing rules, block model).
 */
export const LAYOUT_VERSION = 1;

/**
 * Renderer version for a resume that uses Advanced layout options
 * (`usesLayoutOptions`). Bump it alone when only an option's rendering changes
 * block heights; always above `LAYOUT_VERSION`.
 */
export const LAYOUT_VERSION_WITH_OPTIONS = 2;

/**
 * Whether `meta.style.layout` sets any option. An empty layout, `{ v: 1 }` or
 * no section renames render exactly like no layout (tested), so they don't.
 */
export function usesLayoutOptions(layout: ResumeLayout | undefined): boolean {
  if (!layout) return false;
  return Object.entries(layout).some(([key, value]) => {
    if (key === "v" || value === undefined) return false;
    if (key === "sectionTitles") return Object.values(value as object).some((t) => t !== undefined);
    return true;
  });
}

/** The renderer version that goes into a resume's layout key. */
export function layoutVersionOf(style: ResumeStyle | undefined): number {
  return usesLayoutOptions(effectiveStyle(style)?.layout) ? LAYOUT_VERSION_WITH_OPTIONS : LAYOUT_VERSION;
}

/** Body text never gets smaller than this (pt), whatever the template or the slider says. */
export const MIN_BODY_PT = 8;
/** Below this body size (pt) the editor shows "may be hard to read". */
export const HARD_TO_READ_PT = 9;
/** Line height never gets tighter than this. */
export const MIN_LINE_HEIGHT = 1.2;
/** 1 inch in PDF points. */
export const PT_PER_INCH = 72;

/**
 * Accent colours (headings, rules, links; and Modern's header band). Paper
 * colours, like the templates' `<NAME>_PAPER`: the printed page looks the same
 * in dark mode and in the PDF. Each is checked by `pnpm design:contrast` as
 * text on white AND as the band behind white text (≥ 4.5:1 both ways).
 * Frozen (CLAUDE.md minifier rule).
 */
export const ACCENT_COLORS: Readonly<Record<AccentId, { readonly label: string; readonly color: string }>> = Object.freeze({
  charcoal: Object.freeze({ label: "Charcoal", color: "#27272a" }),
  navy: Object.freeze({ label: "Navy", color: "#1e3a8a" }),
  teal: Object.freeze({ label: "Teal", color: "#0f766e" }),
  green: Object.freeze({ label: "Green", color: "#166534" }),
  maroon: Object.freeze({ label: "Maroon", color: "#9f1239" }),
  purple: Object.freeze({ label: "Purple", color: "#6b21a8" }),
});

const round = (n: number) => Math.round(n * 1000) / 1000;

/** The body size (pt) a style gives in a template, after the floor. */
export function bodySizePt(base: TemplateSpec, style: ResumeStyle | undefined): number {
  return round(Math.max(MIN_BODY_PT, base.font.body * ((style?.bodySize ?? 100) / 100)));
}

/**
 * The template spec with the student's style applied: a new frozen spec, used
 * by the PDF, the HTML preview and pagination alike (so they still can't
 * drift). No style, or `{}`, returns the template's own spec unchanged.
 *
 * - body size: % of the template's, never below 8pt (`MIN_BODY_PT`); the
 *   date/meta size and the headline follow the body's actual factor
 * - heading size: % of the section titles and the name; letter-spacing scales
 *   with them, so it stays ≤ 8% of the size (ATS rule)
 * - line spacing: % of the template's line height, never below 1.2
 * - section spacing: % of the space between sections and entries (not inside an entry)
 * - margins: inches (left/right, top/bottom)
 * - accent: headings, rules and links (and Modern's band); body text stays dark
 * - layout ("Advanced layout", `applyLayout`): contact separator and order,
 *   heading case / weight / colour / rule, section titles, entry and project
 *   layout, skills layout, date position. Content and sizes never change, so
 *   the floors above still hold.
 */
export function resolveSpec(base: TemplateSpec, own: ResumeStyle | undefined): TemplateSpec {
  // "Your original layout" chosen: its detected options under the student's own settings.
  const style = effectiveStyle(own);
  if (!style || Object.entries(style).every(([key, v]) => key === "originalLayout" || key === "useOriginalLayout" || v === undefined)) return base;

  const body = bodySizePt(base, style);
  const bodyFactor = body / base.font.body;
  const headingFactor = (style.headingSize ?? 100) / 100;
  const spacing = (style.sectionSpacing ?? 100) / 100;
  const accent = style.accent ? ACCENT_COLORS[style.accent]?.color : undefined;

  const resolved = Object.freeze<TemplateSpec>({
    ...base,
    paper: accent
      ? Object.freeze({
          ...base.paper,
          accent,
          rule: accent,
          ...(base.paper.band ? { band: accent } : {}),
        })
      : base.paper,
    page: {
      paddingX: style.marginX !== undefined ? round(style.marginX * PT_PER_INCH) : base.page.paddingX,
      paddingY: style.marginY !== undefined ? round(style.marginY * PT_PER_INCH) : base.page.paddingY,
    },
    font: {
      body,
      meta: round(Math.max(Math.min(base.font.meta, MIN_BODY_PT), base.font.meta * bodyFactor)),
      lineHeight: round(Math.max(MIN_LINE_HEIGHT, base.font.lineHeight * ((style.lineSpacing ?? 100) / 100))),
      family: style.font ?? base.font.family,
    },
    gap: {
      section: round(base.gap.section * spacing),
      entry: round(base.gap.entry * spacing),
      line: base.gap.line,
    },
    header: {
      ...base.header,
      nameSize: round(base.header.nameSize * headingFactor),
      headlineSize: round(base.header.headlineSize * bodyFactor),
      paddingBottom: round(base.header.paddingBottom * spacing),
      align: style.headerAlign ?? base.header.align,
    },
    heading: {
      ...base.heading,
      size: round(base.heading.size * headingFactor),
      letterSpacing: round(base.heading.letterSpacing * headingFactor),
    },
    dateFormat: style.dateFormat ?? base.dateFormat,
  });
  return style.layout ? applyLayout(resolved, style.layout) : resolved;
}

/**
 * The layout options on a spec. Each missing option keeps the template's own
 * choice, so `{}` changes nothing.
 */
export function applyLayout(spec: TemplateSpec, layout: ResumeLayout): TemplateSpec {
  const sep = layout.contactSeparator;
  const rule = layout.headingRule;
  const titles = layout.sectionTitles && Object.keys(layout.sectionTitles).length > 0 ? Object.freeze({ ...spec.titles, ...layout.sectionTitles }) : spec.titles;
  return Object.freeze<TemplateSpec>({
    ...spec,
    header: {
      ...spec.header,
      contact: sep === undefined ? spec.header.contact : sep === "none" ? "gap" : "separator",
      separator: sep === "dot" ? "·" : sep === "pipe" ? "|" : spec.header.separator,
      contactOrder: layout.contactOrder ? Object.freeze([...layout.contactOrder]) : spec.header.contactOrder,
    },
    heading: {
      ...spec.heading,
      case: layout.headingCase ?? spec.heading.case,
      weight: layout.headingWeight === undefined ? spec.heading.weight : layout.headingWeight === "bold" ? 700 : 600,
      color: layout.headingColor === undefined ? spec.heading.color : layout.headingColor === "black" ? "ink" : "accent",
      // Rule on: a line under every title. Off: no line (a template's left bar stays).
      variant: rule === undefined ? spec.heading.variant : rule ? "rule" : spec.heading.variant === "rule" ? "plain" : spec.heading.variant,
    },
    titles,
    entry: { layout: layout.entryLayout ?? spec.entry.layout, date: layout.datePosition ?? spec.entry.date },
    projects: { tech: layout.projectTech ?? spec.projects.tech, org: layout.projectOrg ?? spec.projects.org },
    skills: layout.skillsLayout === undefined ? spec.skills : layout.skillsLayout === "list" ? "list" : "lines",
  });
}
