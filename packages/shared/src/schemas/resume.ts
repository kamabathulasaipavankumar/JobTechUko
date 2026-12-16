import { z } from "zod";
import { ResumeStyleSchema } from "./style";

/**
 * Canonical resume data model. Every resume is stored and exchanged as JSON
 * that validates against `ResumeSchema`. Bump `RESUME_SCHEMA_VERSION` on any
 * breaking change and add a migration.
 */
export const RESUME_SCHEMA_VERSION = 2 as const;
// v2 (Step 2.3): links and languages gained `id`, so every editable item can be
// targeted by AI change proposals. Stored v1 documents are upgraded on read by
// `upgradeResume()` / `parseStoredResume()` (schemas/upgrade.ts).

const id = z.string().min(1);

/** Partial ISO date: "2025", "2025-06", or "2025-06-15". */
export const PartialDateSchema = z
  .string()
  .regex(/^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?$/, {
    message: "Use YYYY, YYYY-MM or YYYY-MM-DD",
  });

export const DateRangeSchema = z.object({
  start: PartialDateSchema.optional(),
  /** Omit with `current: true` for ongoing roles/courses. */
  end: PartialDateSchema.optional(),
  current: z.boolean().default(false),
});

export const LinkSchema = z.object({
  id,
  label: z.string().min(1).max(40),
  url: z.url(),
});

export const PersonalInfoSchema = z.object({
  fullName: z.string().min(1).max(100),
  headline: z.string().max(120).optional(),
  email: z.email(),
  /** E.164, e.g. "+919876543210". */
  phone: z
    .string()
    .regex(/^\+[1-9]\d{7,14}$/, { message: "Use international format, e.g. +919876543210" })
    .optional(),
  city: z.string().max(60).optional(),
  state: z.string().max(60).optional(),
  links: z.array(LinkSchema).max(6).default([]),
});

/** Indian institutions report scores in several ways. */
export const ScoreSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("cgpa"), value: z.number().min(0), outOf: z.number().positive().default(10) }),
  z.object({ type: z.literal("percentage"), value: z.number().min(0).max(100) }),
  z.object({ type: z.literal("grade"), value: z.string().min(1).max(10) }),
]);

export const EducationLevelSchema = z.enum([
  "class_10",
  "class_12",
  "diploma",
  "undergraduate",
  "postgraduate",
  "doctorate",
  "other",
]);

export const EducationSchema = z.object({
  id,
  level: EducationLevelSchema,
  institution: z.string().min(1).max(150),
  /** e.g. "B.Tech", "B.Com", "CBSE", "State Board". */
  degree: z.string().max(100).optional(),
  fieldOfStudy: z.string().max(100).optional(),
  /** Affiliating university or examination board. */
  boardOrUniversity: z.string().max(150).optional(),
  dates: DateRangeSchema.optional(),
  score: ScoreSchema.optional(),
  highlights: z.array(z.string().max(300)).max(5).default([]),
});

export const ExperienceTypeSchema = z.enum([
  "internship",
  "full_time",
  "part_time",
  "freelance",
  "apprenticeship",
  "volunteer",
]);

export const ExperienceSchema = z.object({
  id,
  type: ExperienceTypeSchema,
  role: z.string().min(1).max(100),
  organization: z.string().min(1).max(150),
  location: z.string().max(100).optional(),
  remote: z.boolean().default(false),
  dates: DateRangeSchema.optional(),
  bullets: z.array(z.string().max(300)).max(8).default([]),
});

export const ProjectSchema = z.object({
  id,
  name: z.string().min(1).max(100),
  /** The company, lab, club or client it was done at or for ("Ninestars"); shown as "Name · Organization". */
  organization: z.string().max(150).optional(),
  role: z.string().max(100).optional(),
  description: z.string().max(500).optional(),
  techStack: z.array(z.string().max(40)).max(15).default([]),
  links: z.array(LinkSchema).max(3).default([]),
  dates: DateRangeSchema.optional(),
  bullets: z.array(z.string().max(300)).max(6).default([]),
});

export const SkillGroupSchema = z.object({
  id,
  /** e.g. "Languages", "Frameworks", "Tools". */
  category: z.string().min(1).max(50),
  skills: z.array(z.string().min(1).max(40)).min(1).max(25),
});

export const CertificationSchema = z.object({
  id,
  name: z.string().min(1).max(150),
  issuer: z.string().max(100).optional(),
  date: PartialDateSchema.optional(),
  credentialUrl: z.url().optional(),
});

/** Achievements, positions of responsibility, extracurriculars, etc. */
export const HighlightSchema = z.object({
  id,
  title: z.string().min(1).max(150),
  organization: z.string().max(150).optional(),
  date: PartialDateSchema.optional(),
  description: z.string().max(300).optional(),
});

export const LanguageSchema = z.object({
  id,
  name: z.string().min(1).max(40),
  proficiency: z.enum(["native", "fluent", "professional", "intermediate", "basic"]).optional(),
});

export const SectionKeySchema = z.enum([
  "summary",
  "education",
  "experience",
  "projects",
  "skills",
  "certifications",
  "achievements",
  "positionsOfResponsibility",
  "extracurriculars",
  "languages",
]);

/** Resume templates (packages/templates renders each one as HTML and PDF). */
export const TEMPLATE_IDS = ["classic", "modern", "compact", "plain", "clean", "serif-standard", "stack", "builder", "commerce", "campus-serif", "ledger", "first-step", "graduate", "intern-ready", "professional"] as const;
export const TemplateIdSchema = z.enum(TEMPLATE_IDS);
export type TemplateId = z.output<typeof TemplateIdSchema>;

export const ResumeSchema = z.object({
  schemaVersion: z.literal(RESUME_SCHEMA_VERSION),
  personal: PersonalInfoSchema,
  summary: z.string().max(600).optional(),
  education: z.array(EducationSchema).default([]),
  experience: z.array(ExperienceSchema).default([]),
  projects: z.array(ProjectSchema).default([]),
  skills: z.array(SkillGroupSchema).default([]),
  certifications: z.array(CertificationSchema).default([]),
  achievements: z.array(HighlightSchema).default([]),
  positionsOfResponsibility: z.array(HighlightSchema).default([]),
  extracurriculars: z.array(HighlightSchema).default([]),
  languages: z.array(LanguageSchema).default([]),
  meta: z
    .object({
      templateId: TemplateIdSchema.default("classic"),
      /** Opt-in only. Legacy documents always retain their saved order. */
      useTemplateOrder: z.boolean().optional(),
      /** Render order; sections not listed are hidden. */
      sectionOrder: z.array(SectionKeySchema).default([
        "summary",
        "education",
        "experience",
        "projects",
        "skills",
        "certifications",
        "achievements",
        "positionsOfResponsibility",
        "extracurriculars",
        "languages",
      ]),
      /** Target role used to tailor AI suggestions. */
      targetRole: z.string().max(100).optional(),
      /** Font, sizes, spacing, margins, accent, date format; missing = template defaults (schemas/style.ts). */
      style: ResumeStyleSchema.optional(),
      /** Source spellings only. Keep the canonical fields valid for forms, links and sorting. */
      importDisplay: z.object({
        phone: z.string().regex(/^[+\d ().-]{1,60}$/).optional(),
        dates: z.array(z.object({ id, text: z.string().min(1).max(80) })).max(70),
      }).optional(),
    })
    .prefault({}),
});

/** Shape after parsing (defaults filled in). */
export type Resume = z.output<typeof ResumeSchema>;
/** Shape accepted by `ResumeSchema.parse` (defaults optional). */
export type ResumeInput = z.input<typeof ResumeSchema>;
export type PersonalInfo = z.output<typeof PersonalInfoSchema>;
export type Education = z.output<typeof EducationSchema>;
export type Experience = z.output<typeof ExperienceSchema>;
export type Project = z.output<typeof ProjectSchema>;
export type SkillGroup = z.output<typeof SkillGroupSchema>;
export type Certification = z.output<typeof CertificationSchema>;
export type Highlight = z.output<typeof HighlightSchema>;
export type Score = z.output<typeof ScoreSchema>;
export type SectionKey = z.output<typeof SectionKeySchema>;
