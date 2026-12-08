import { TEMPLATE_IDS, type Resume, type TemplateId } from "@resumora/shared";
import { DOM_PRIMITIVES, DOM_PRIMITIVES_EMBEDDED } from "./dom";
import { ResumeDocument, pageCapacity, pageSlack, type PageBreaks, type PageFrame } from "./document";
import { A4, MAX_PAGE_BREAKS, formatPageBreaks, measureBlocks, paginate, parsePageBreaks, type BlockSize } from "./page";
import type { TemplatePaper, TemplateSpec } from "./spec";
import { TEMPLATES, getTemplateSpec } from "./templates";

/**
 * HTML entry (client- and server-safe). The PDF renderer lives in
 * `@resumora/templates/pdf` so react-pdf never reaches a client bundle.
 */
export {
  A4,
  MAX_PAGE_BREAKS,
  TEMPLATES,
  TEMPLATE_IDS,
  formatPageBreaks,
  getTemplateSpec,
  measureBlocks,
  pageCapacity,
  pageSlack,
  paginate,
  parsePageBreaks,
};
export type { BlockSize, PageBreaks, PageFrame, TemplateId, TemplatePaper, TemplateSpec };

export type TemplateProps = {
  /** Must be a schema-valid resume (parse with ResumeSchema first). */
  resume: Resume;
  /**
   * Inside another page (editor preview, landing page): the name is a <p>,
   * section titles are <h3> and links are plain text. Standalone: h1/h2 and <a>.
   */
  embedded?: boolean;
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
 * in the template named by `templateId` or `resume.meta.templateId`. Pure, no hooks.
 */
export function ResumeTemplate({ resume, embedded = false, templateId, breaks, page, frame }: TemplateProps) {
  return (
    <ResumeDocument
      resume={resume}
      spec={getTemplateSpec(templateId ?? resume.meta.templateId)}
      p={embedded ? DOM_PRIMITIVES_EMBEDDED : DOM_PRIMITIVES}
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
