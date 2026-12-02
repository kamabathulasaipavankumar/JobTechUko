import { CLASSIC_PAPER, ClassicTemplate, type TemplateProps } from "./classic/classic-template";
import { A4, estimatePages } from "./page";

// Palettes returned whole (getTemplatePaper) must be Object.freeze'd at their
// definition; see classic-template.tsx and `pnpm check:bundle`.
export { A4, CLASSIC_PAPER, ClassicTemplate, estimatePages };
export type { TemplateProps };

/** Template ids available today (`resume.meta.templateId`). */
export const TEMPLATE_IDS = ["classic"] as const;
export type TemplateId = (typeof TEMPLATE_IDS)[number];

/**
 * Renders the template named by `resume.meta.templateId` (unknown ids fall
 * back to Classic). Static switch, so it's safe for React Compiler and SSR.
 */
export function ResumeTemplate(props: TemplateProps) {
  switch (props.resume.meta.templateId) {
    case "classic":
    default:
      return <ClassicTemplate {...props} />;
  }
}

export type TemplatePaper = { paper: string; ink: string; muted: string; accent: string; rule: string };

/** Paper colors of the template named by `templateId` (for host UI such as the overflow fade). */
export function getTemplatePaper(templateId: string | undefined): TemplatePaper {
  switch (templateId) {
    case "classic":
    default:
      return CLASSIC_PAPER;
  }
}
