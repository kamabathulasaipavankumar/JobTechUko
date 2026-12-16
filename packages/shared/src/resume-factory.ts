import { RESUME_SCHEMA_VERSION, ResumeSchema, type Resume, type SectionKey, type TemplateId } from "./schemas/resume";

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
  // A legacy resume may have a deliberate order identical to a preset. Never infer opt-in.
  const previous = templateSectionOrder(meta.templateId);
  const follows = meta.useTemplateOrder && previous.length === meta.sectionOrder.length &&
    previous.every((key, i) => key === meta.sectionOrder[i]);
  return follows ? { ...meta, ...newResumeMeta(templateId) } : { ...meta, templateId };
}

export function createEmptyResume({ fullName, email }: { fullName: string; email: string }): Resume {
  return ResumeSchema.parse({
    schemaVersion: RESUME_SCHEMA_VERSION,
    personal: { fullName, email },
    meta: newResumeMeta(),
  });
}
