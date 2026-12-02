import type { TemplateId } from "@resumora/shared";
import { CLASSIC_SPEC } from "./classic/classic-spec";
import { COMPACT_SPEC } from "./compact/compact-spec";
import { MODERN_SPEC } from "./modern/modern-spec";
import type { TemplateSpec } from "./spec";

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
