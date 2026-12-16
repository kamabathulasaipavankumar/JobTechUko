import { RESUME_SCHEMA_VERSION, ResumeSchema, SectionKeySchema, type Resume, type SectionKey, type TemplateId } from "./schemas/resume";

export const NEW_TEMPLATE = "first-step" as const;

/** Only the leading sections differ. Keep every remaining section in schema order. */
const leading = Object.freeze({
  "first-step": ["education", "summary", "projects", "skills"],
  graduate: ["education", "achievements", "projects"],
  "intern-ready": ["education", "skills", "projects"],
  "campus-serif": ["education", "projects", "certifications"],
  stack: ["skills", "projects", "experience"],
  builder: ["projects", "skills", "experience"],
  professional: ["experience", "skills", "summary"],
  commerce: ["summary", "experience", "certifications"],
  ledger: ["experience", "certifications", "skills"],
  clean: ["summary", "skills", "experience"],
  plain: ["summary", "experience", "education"],
  "serif-standard": ["summary", "education", "experience"],
} satisfies Partial<Record<TemplateId, SectionKey[]>>);

export function templateSectionOrder(id: TemplateId): SectionKey[] {
  const first: readonly SectionKey[] = id in leading ? leading[id as keyof typeof leading] : [];
  return [...new Set([...first, ...SectionKeySchema.options])];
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
