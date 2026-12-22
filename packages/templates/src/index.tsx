import { TEMPLATE_IDS, hashResumeLayout, type Resume, type TemplateId } from "@jobtechuko/shared";
import { DOM_PRIMITIVES, DOM_PRIMITIVES_EMBEDDED, DOM_PRIMITIVES_FIND } from "./dom";
import { ResumeDocument, blockCount, pageCapacity, pageSlack, type PageBreaks, type PageFrame } from "./document";
import { A4, MAX_PAGE_BREAKS, formatPageBreaks, measureBlocks, paginate, parsePageBreaks, type BlockSize } from "./page";
import {
  DEFAULT_FONT_ID,
  RESUME_FONTS,
  cssFontFamily,
  fontFaceCss,
  fontLoadDescriptors,
  getResumeFont,
  type ResumeFont,
} from "./fonts";
import { fitCandidates, fitToOnePage, type FitResult } from "./fit";
import type { TemplatePaper, TemplateSpec } from "./spec";
import { ACCENT_COLORS, HARD_TO_READ_PT, LAYOUT_VERSION, LAYOUT_VERSION_WITH_OPTIONS, MIN_BODY_PT, PT_PER_INCH, bodySizePt, layoutVersionOf, resolveSpec, usesLayoutOptions } from "./style";
import { TEMPLATES, getDefaultSpec, getResumeSpec, getTemplateSpec } from "./templates";

/**
 * HTML entry (client- and server-safe). The PDF renderer lives in
 * `@jobtechuko/templates/pdf` so react-pdf never reaches a client bundle.
 */
export {
  A4,
  ACCENT_COLORS,
  DEFAULT_FONT_ID,
  HARD_TO_READ_PT,
  LAYOUT_VERSION,
  LAYOUT_VERSION_WITH_OPTIONS,
  usesLayoutOptions,
  MAX_PAGE_BREAKS,
  MIN_BODY_PT,
  PT_PER_INCH,
  RESUME_FONTS,
  TEMPLATES,
  TEMPLATE_IDS,
  bodySizePt,
  fitCandidates,
  fitToOnePage,
  cssFontFamily,
  fontFaceCss,
  fontLoadDescriptors,
  formatPageBreaks,
  getResumeFont,
  getDefaultSpec,
  getResumeSpec,
  getTemplateSpec,
  measureBlocks,
  pageCapacity,
  pageSlack,
  paginate,
  parsePageBreaks,
  resolveSpec,
};
export type { BlockSize, FitResult, PageBreaks, PageFrame, ResumeFont, TemplateId, TemplatePaper, TemplateSpec };

/**
 * Key of everything that decides where this resume's pages break (content,
 * template, section order, style, renderer version). Page breaks measured for
 * one key are only valid for a document with the same key. A resume without
 * Advanced layout options keeps the key it had before they existed (version
 * 1), so its stored breaks still apply; one with options uses version 2.
 */
export function layoutKey(resume: Resume): string {
  return hashResumeLayout(resume, layoutVersionOf(resume.meta.style));
}

/**
 * How many unbreakable blocks this resume has in its template (with its style):
 * page breaks must be below it. The server validates breaks a client wants to
 * store with this (`validPageBreaks` in @jobtechuko/shared).
 */
export function countResumeBlocks(resume: Resume): number {
  return blockCount({ resume, spec: getResumeSpec(resume), p: DOM_PRIMITIVES });
}

export type TemplateProps = {
  /** Must be a schema-valid resume (parse with ResumeSchema first). */
  resume: Resume;
  /**
   * Inside another page (editor preview, landing page): the name is a <p>,
   * section titles are <h3> and links are plain text. Standalone: h1/h2 and <a>.
   */
  embedded?: boolean;
  findFields?: boolean;
  /** Render with this template instead of `resume.meta.templateId` (picker thumbnails, landing switcher). */
  templateId?: TemplateId;
  /**
   * Split into A4 pages at these blocks (from `paginate(measureBlocks(…))`).
   * Without breaks: one page that grows with the content (thumbnails).
   */
  breaks?: PageBreaks;
  /** With `breaks`: render only this page (0-based). */
  page?: number;
  /** Wraps each page (the editor's card and "Page 1 of 2" label). */
  frame?: PageFrame;
};

/**
 * Renders the resume as HTML A4 pages (794×1123 px each; the host scales them)
 * in the template named by `templateId` or `resume.meta.templateId`, with the
 * resume's `meta.style` applied. The host loads the chosen font (`fontFaceCss`).
 * Pure, no hooks.
 */
export function ResumeTemplate({ resume, embedded = false, findFields = false, templateId, breaks, page, frame }: TemplateProps) {
  return (
    <ResumeDocument
      resume={resume}
      spec={getResumeSpec(resume, templateId)}
      p={embedded && findFields ? DOM_PRIMITIVES_FIND : embedded ? DOM_PRIMITIVES_EMBEDDED : DOM_PRIMITIVES}
      breaks={breaks}
      page={page}
      frame={frame}
    />
  );
}

/** Paper colors of a template (for host UI such as the overflow fade). */
export function getTemplatePaper(templateId: string | undefined): TemplatePaper {
  return getTemplateSpec(templateId).paper;
}
export { letterForResume, letterFilename, LETTER_OVERFLOW } from "./letter";
