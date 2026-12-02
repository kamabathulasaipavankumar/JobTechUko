import { TEMPLATE_IDS, type Resume, type TemplateId } from "@resumora/shared";
import { DOM_PRIMITIVES, DOM_PRIMITIVES_EMBEDDED } from "./dom";
import { ResumeDocument } from "./document";
import { A4, estimatePages } from "./page";
import type { TemplatePaper, TemplateSpec } from "./spec";
import { TEMPLATES, getTemplateSpec } from "./templates";

/**
 * HTML entry (client- and server-safe). The PDF renderer lives in
 * `@resumora/templates/pdf` so react-pdf never reaches a client bundle.
 */
export { A4, TEMPLATES, TEMPLATE_IDS, estimatePages, getTemplateSpec };
export type { TemplateId, TemplatePaper, TemplateSpec };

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
};

/**
 * Renders the resume as one A4 page of HTML (794×1123 px; the host scales it)
 * in the template named by `templateId` or `resume.meta.templateId`. Pure, no hooks.
 */
export function ResumeTemplate({ resume, embedded = false, templateId }: TemplateProps) {
  return (
    <ResumeDocument
      resume={resume}
      spec={getTemplateSpec(templateId ?? resume.meta.templateId)}
      p={embedded ? DOM_PRIMITIVES_EMBEDDED : DOM_PRIMITIVES}
    />
  );
}

/** Paper colors of a template (for host UI such as the overflow fade). */
export function getTemplatePaper(templateId: string | undefined): TemplatePaper {
  return getTemplateSpec(templateId).paper;
}
