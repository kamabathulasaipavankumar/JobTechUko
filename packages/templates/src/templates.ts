import type { Resume, TemplateId } from "@jobtechuko/shared";
import { CLASSIC_SPEC } from "./classic/classic-spec";
import { COMPACT_SPEC } from "./compact/compact-spec";
import { MODERN_SPEC } from "./modern/modern-spec";
import type { TemplateSpec } from "./spec";
import { resolveSpec } from "./style";

/** All templates, in picker order. */
export const TEMPLATES: readonly TemplateSpec[] = Object.freeze([CLASSIC_SPEC, MODERN_SPEC, COMPACT_SPEC]);

/**
 * Spec for a template id (unknown ids fall back to Classic). A static switch
 * rather than a lookup object, which the React Compiler and the minifier handle safely.
 */
export function getTemplateSpec(templateId: TemplateId | string | undefined): TemplateSpec {
  switch (templateId) {
    case "modern":
      return MODERN_SPEC;
    case "compact":
      return COMPACT_SPEC;
    case "classic":
    default:
      return CLASSIC_SPEC;
  }
}

/**
 * The spec a resume renders with: its template (or `templateId`) with its
 * `meta.style` applied (`resolveSpec`). Use this everywhere a resume is laid
 * out (preview, PDF, pagination), never the bare template spec.
 */
export function getResumeSpec(resume: Resume, templateId?: TemplateId): TemplateSpec {
  return resolveSpec(getTemplateSpec(templateId ?? resume.meta.templateId), resume.meta.style);
}
