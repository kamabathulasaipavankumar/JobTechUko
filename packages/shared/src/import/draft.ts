import { z } from "zod";
import { EducationLevelSchema, ExperienceTypeSchema, LanguageSchema } from "../schemas/resume";

/**
 * What the AI returns when it parses resume text: a LENIENT mirror of
 * ResumeSchema. No ids (the server adds them), every field may be null, dates
 * are the strings the model saw. A missing institution or date mustn't fail the
 * whole parse: the student fixes those on the review screen, and
 * `draftToResume` turns this into a (possibly incomplete) Resume.
 *
 * Contacts are placeholders ([EMAIL_1], [PHONE_1], [LINK_1]) here; the server
 * restores them in code (redact.ts).
 */

const text = (max = 1000) => z.string().max(max).nullish();
const list = (max = 30, itemMax = 1000) => z.array(z.string().max(itemMax)).max(max).nullish();

const DraftDatesSchema = z
  .object({
    start: text(40),
    end: text(40),
    current: z.boolean().nullish(),
  })
  .nullish();

const DraftLinkSchema = z.object({ label: text(60), url: z.string().max(500) });

const DraftHighlightSchema = z.object({
  title: text(300),
  organization: text(300),
  date: text(40),
  description: text(1000),
});

export const ImportDraftSchema = z.object({
  personal: z
    .object({
      fullName: text(150),
      headline: text(300),
      email: text(200),
      phone: text(60),
      city: text(100),
      state: text(100),
      links: z.array(DraftLinkSchema).max(20).nullish(),
    })
    .nullish(),
  summary: text(2000),
  education: z
    .array(
      z.object({
        level: EducationLevelSchema.nullish(),
        institution: text(300),
        degree: text(200),
        fieldOfStudy: text(200),
        boardOrUniversity: text(300),
        dates: DraftDatesSchema,
        score: z
          .object({
            type: z.enum(["cgpa", "percentage", "grade"]),
            value: z.union([z.number(), z.string().max(20)]),
            outOf: z.number().nullish(),
          })
          .nullish(),
        highlights: list(15),
      }),
    )
    .max(20)
    .nullish(),
  experience: z
    .array(
      z.object({
        type: ExperienceTypeSchema.nullish(),
        role: text(200),
        organization: text(300),
        location: text(200),
        dates: DraftDatesSchema,
        bullets: list(20),
      }),
    )
    .max(20)
    .nullish(),
  projects: z
    .array(
      z.object({
        name: text(200),
        /** The company, lab, club or client: a line under the project's name that is only an organization. */
        organization: text(200),
        role: text(200),
        description: text(1500),
        techStack: list(40, 100),
        links: z.array(DraftLinkSchema).max(10).nullish(),
        dates: DraftDatesSchema,
        bullets: list(20),
      }),
    )
    .max(20)
    .nullish(),
  skills: z
    .array(z.object({ category: text(100), skills: list(60, 100) }))
    .max(20)
    .nullish(),
  certifications: z
    .array(
      z.object({
        name: text(300),
        issuer: text(200),
        date: text(40),
        credentialUrl: text(500),
      }),
    )
    .max(30)
    .nullish(),
  achievements: z.array(DraftHighlightSchema).max(30).nullish(),
  positionsOfResponsibility: z.array(DraftHighlightSchema).max(30).nullish(),
  extracurriculars: z.array(DraftHighlightSchema).max(30).nullish(),
  languages: z
    .array(z.object({ name: text(60), proficiency: LanguageSchema.shape.proficiency.nullish() }))
    .max(20)
    .nullish(),
});

export type ImportDraft = z.output<typeof ImportDraftSchema>;
