import { PLAIN_SPEC } from "./plain/plain-spec";
import { CLEAN_SPEC } from "./clean/clean-spec";
import { SERIF_STANDARD_SPEC } from "./serif-standard/serif-standard-spec";
import { STACK_SPEC } from "./stack/stack-spec";
import { BUILDER_SPEC } from "./builder/builder-spec";
import { COMMERCE_SPEC } from "./commerce/commerce-spec";
import { CAMPUS_SERIF_SPEC } from "./campus-serif/campus-serif-spec";
import { LEDGER_SPEC } from "./ledger/ledger-spec";
import { FIRST_STEP_SPEC } from "./first-step/first-step-spec";
import { GRADUATE_SPEC } from "./graduate/graduate-spec";
import { INTERN_READY_SPEC } from "./intern-ready/intern-ready-spec";
import { PROFESSIONAL_SPEC } from "./professional/professional-spec";
import { withoutOriginalLayout, type Resume, type TemplateId } from "@jobtechuko/shared";
import { CLASSIC_SPEC } from "./classic/classic-spec";
import { COMPACT_SPEC } from "./compact/compact-spec";
import { MODERN_SPEC } from "./modern/modern-spec";
import type { TemplateSpec } from "./spec";
import { resolveSpec } from "./style";

/** All templates, in schema order. */
export const TEMPLATES: readonly TemplateSpec[] = Object.freeze([CLASSIC_SPEC, MODERN_SPEC, COMPACT_SPEC,
  PLAIN_SPEC,
  CLEAN_SPEC,
  SERIF_STANDARD_SPEC,
  STACK_SPEC,
  BUILDER_SPEC,
  COMMERCE_SPEC,
  CAMPUS_SERIF_SPEC,
  LEDGER_SPEC,
  FIRST_STEP_SPEC,
  GRADUATE_SPEC,
  INTERN_READY_SPEC,
  PROFESSIONAL_SPEC,
]);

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
    case "plain":
      return PLAIN_SPEC;
    case "clean":
      return CLEAN_SPEC;
    case "serif-standard":
      return SERIF_STANDARD_SPEC;
    case "stack":
      return STACK_SPEC;
    case "builder":
      return BUILDER_SPEC;
    case "commerce":
      return COMMERCE_SPEC;
    case "campus-serif":
      return CAMPUS_SERIF_SPEC;
    case "ledger":
      return LEDGER_SPEC;
    case "first-step":
      return FIRST_STEP_SPEC;
    case "graduate":
      return GRADUATE_SPEC;
    case "intern-ready":
      return INTERN_READY_SPEC;
    case "professional":
      return PROFESSIONAL_SPEC;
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
  // Another template shown in place of this one (a thumbnail) never takes "Your original layout".
  const style = templateId && templateId !== resume.meta.templateId ? withoutOriginalLayout(resume.meta.style) : resume.meta.style;
  return resolveSpec(getTemplateSpec(templateId ?? resume.meta.templateId), style);
}

/**
 * The spec a resume's style settings start from: its template, or with "Your
 * original layout" chosen, First Step with the detected options. The Style
 * panel shows these as the defaults; "Reset to template defaults" returns here.
 */
export function getDefaultSpec(resume: Resume): TemplateSpec {
  const { originalLayout, useOriginalLayout } = resume.meta.style ?? {};
  return resolveSpec(getTemplateSpec(resume.meta.templateId), originalLayout && useOriginalLayout ? { originalLayout, useOriginalLayout } : undefined);
}
