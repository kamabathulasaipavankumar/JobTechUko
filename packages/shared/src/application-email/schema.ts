import { z } from "zod";
import { SUBJECT_MAX } from "./subject";

export const APPLICATION_EMAIL_VERSION = 1;
export const BODY_MAX = 2000;
/** Body sentences the model writes (the greeting and the signature are code). */
export const MODEL_LINES = Object.freeze({ min: 3, max: 5 });

export const APPLICATION_EMAIL_SOURCES = ["ai", "template"] as const;
/** Why the template was used: the student chose it, or AI couldn't help this time. */
export const TEMPLATE_REASONS = ["chosen", "ai_off", "quota", "filtered", "error"] as const;
export type TemplateReason = (typeof TEMPLATE_REASONS)[number];

const Subject = z.string().trim().min(1).max(SUBJECT_MAX).refine((s) => !/[\r\n]/.test(s), "One line only");
const Body = z.string().trim().min(1).max(BODY_MAX);

/**
 * Stored in `resumes.application_email` on a tailored copy (metadata: autosave
 * never writes it). The signature (Resume attached, name, phone) is NOT
 * stored: `composeEmail` builds it from the copy each time, so it is always
 * current. `createdAt` changes with every new draft; a save is accepted only
 * for the draft it was made on.
 */
export const ApplicationEmailSchema = z
  .object({
    v: z.literal(APPLICATION_EMAIL_VERSION),
    jobId: z.uuid(),
    to: z.email().max(254).nullable(),
    subject: Subject,
    body: Body,
    includePhone: z.boolean(),
    source: z.enum(APPLICATION_EMAIL_SOURCES),
    templateReason: z.enum(TEMPLATE_REASONS).optional(),
    createdAt: z.iso.datetime(),
    editedAt: z.iso.datetime().nullable(),
  })
  .refine((d) => (d.source === "template") === (d.templateReason !== undefined), {
    message: "A template draft says why; an AI draft doesn't",
    path: ["templateReason"],
  });
export type ApplicationEmail = z.infer<typeof ApplicationEmailSchema>;

/** What the student can edit (the save action takes these plus the draft's createdAt). */
export const ApplicationEmailEditSchema = z.object({
  to: z.union([z.email().max(254), z.literal("")]).transform((v) => v || null),
  subject: Subject,
  body: Body,
  includePhone: z.boolean(),
});
export type ApplicationEmailEdit = z.infer<typeof ApplicationEmailEditSchema>;

/** "Your resume changed since this draft": the copy was saved after the draft was made. */
export function draftIsOutdated(draft: Pick<ApplicationEmail, "createdAt">, resumeUpdatedAt: string | Date): boolean {
  return new Date(resumeUpdatedAt).getTime() > new Date(draft.createdAt).getTime();
}
