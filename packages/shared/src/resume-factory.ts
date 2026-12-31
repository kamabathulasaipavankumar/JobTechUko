import { z } from "zod";
import { isOriginalLayoutActive, withoutOriginalLayout } from "./format/original-layout";
import { RESUME_SCHEMA_VERSION, ResumeSchema, TemplateIdSchema, type Resume, type SectionKey, type TemplateId } from "./schemas/resume";

export const NEW_TEMPLATE = "first-step" as const;

/** Picker groups and order defaults share the same template membership. */
export const TEMPLATE_GROUPS: readonly (readonly [string, readonly TemplateId[]])[] = Object.freeze([
  ["Simple/ATS", ["classic", "plain", "serif-standard"]],
  ["Tech", ["modern", "stack", "builder"]],
  ["Non-tech", ["commerce", "campus-serif", "ledger"]],
  ["Fresher", ["first-step", "graduate", "intern-ready"]],
  ["Experienced", ["professional", "clean", "compact"]],
]);

export function templateSectionOrder(id: TemplateId): SectionKey[] {
  const group = TEMPLATE_GROUPS.find(([, ids]) => ids.includes(id))?.[0];
  const main: SectionKey[] = group === "Fresher"
    ? ["education", "projects", "skills", "experience"]
    : group === "Tech"
      ? ["skills", "projects", "experience", "education"]
      : ["experience", "projects", "skills", "education"];
  return ["summary", ...main, "certifications", "achievements", "positionsOfResponsibility", "extracurriculars", "languages"];
}

export function newResumeMeta(templateId: TemplateId = NEW_TEMPLATE): Resume["meta"] {
  return { templateId, sectionOrder: templateSectionOrder(templateId), useTemplateOrder: true };
}

export function selectTemplate(meta: Resume["meta"], templateId: TemplateId): Resume["meta"] {
  // Another template: "Your original layout" is switched off, its profile kept (choosing it again restores it).
  const style = withoutOriginalLayout(meta.style);
  const base = style === meta.style ? meta : { ...meta, style };
  // A legacy resume may have a deliberate order identical to a preset. Never infer opt-in.
  const previous = templateSectionOrder(base.templateId);
  const follows = base.useTemplateOrder && previous.length === base.sectionOrder.length &&
    previous.every((key, i) => key === base.sectionOrder[i]);
  return follows ? { ...base, ...newResumeMeta(templateId) } : { ...base, templateId };
}

/** What the template picker chooses: one of the templates, or "Your original layout" (an imported PDF's). */
export const ORIGINAL_TEMPLATE = "original" as const;
export const TemplateChoiceSchema = z.union([TemplateIdSchema, z.literal(ORIGINAL_TEMPLATE)]);
export type TemplateChoice = z.output<typeof TemplateChoiceSchema>;

/** The picker's current choice for a resume. */
export function templateChoice(meta: Resume["meta"]): TemplateChoice {
  return isOriginalLayoutActive(meta) ? ORIGINAL_TEMPLATE : meta.templateId;
}

/**
 * "Your original layout": First Step with the profile's detected options
 * (`effectiveStyle`) and its detected section order (sections it didn't see
 * keep their place after them). Without a profile, nothing changes.
 */
export function selectOriginalLayout(meta: Resume["meta"]): Resume["meta"] {
  const profile = meta.style?.originalLayout;
  if (!profile) return meta;
  const detected = profile.options.sectionOrder ?? [];
  const order = detected.length
    ? { sectionOrder: [...detected, ...meta.sectionOrder.filter((key) => !detected.includes(key))], useTemplateOrder: false }
    : {};
  const template = detected.length ? { ...meta, templateId: NEW_TEMPLATE } : selectTemplate(meta, NEW_TEMPLATE);
  return { ...template, ...order, style: { ...template.style, originalLayout: profile, useOriginalLayout: true } };
}

/** Applies a picker choice. */
export function chooseTemplate(meta: Resume["meta"], choice: TemplateChoice): Resume["meta"] {
  return choice === ORIGINAL_TEMPLATE ? selectOriginalLayout(meta) : selectTemplate(meta, choice);
}

/**
 * The two ways to start a new resume: a first resume (First Step: education and
 * projects first) or "I have work experience" (Professional: Summary, then
 * Experience). Only the template and its section order differ; the content is
 * empty either way.
 */
export const ResumeStartSchema = z.enum(["first", "experienced"]);
export type ResumeStart = z.output<typeof ResumeStartSchema>;
export const START_TEMPLATE = Object.freeze({ first: NEW_TEMPLATE, experienced: "professional" } satisfies Record<ResumeStart, TemplateId>);

export function createEmptyResume({ fullName, email, start = "first" }: { fullName: string; email: string; start?: ResumeStart }): Resume {
  return ResumeSchema.parse({
    schemaVersion: RESUME_SCHEMA_VERSION,
    personal: { fullName, email },
    meta: newResumeMeta(START_TEMPLATE[start]),
  });
}
