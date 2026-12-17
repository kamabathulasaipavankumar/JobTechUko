import { z } from "zod";
import type { Resume } from "../schemas/resume";
import type { JobExtraction } from "../tailoring/job";
import { bodyFromLines } from "./compose";
import { checkSubject } from "./filter";
import { recipientChoice, recipientForDraft } from "./recipient";
import { APPLICATION_EMAIL_VERSION, ApplicationEmailSchema, type ApplicationEmail, type TemplateReason } from "./schema";
import { defaultSubject, findSubjectInstruction, subjectFromJobPost } from "./subject";

/** What `POST /api/resume/:id/application-email` takes. */
export const ApplicationEmailRequestSchema = z.object({
  mode: z.enum(["ai", "template"]),
  /** The recipient in the field now (typed or chosen): kept when drafting again. "" = none. */
  to: z.union([z.email().max(254), z.literal("")]).default(""),
  includePhone: z.boolean().default(true),
});
export type ApplicationEmailRequest = z.infer<typeof ApplicationEmailRequestSchema>;

/** Its answer (JSON, not streamed: a 409 must be a status, and the call is short). */
export type ApplicationEmailResponse = { ok: true; draft: ApplicationEmail } | { ok: false; error: string; code?: string };

/** The job a draft is made for: the copy's job post and its stored extraction. */
export type EmailJob = { id: string; description: string; company: string | null; extraction: JobExtraction | null };

/**
 * The subject line made in code when the job post gives a format or a job
 * code; null when the model should propose one (Decision 4).
 */
export function jobPostSubject(resume: Resume, job: EmailJob): string | null {
  return subjectFromJobPost(findSubjectInstruction(job.description), {
    name: resume.personal.fullName,
    role: job.extraction?.role,
  });
}

/**
 * One draft, from body sentences that already passed `filterEmailLines` (AI)
 * or came from `templateLines`. Everything else is code: the recipient (the
 * student's own choice wins, then a safe prefill, else none), the subject (the
 * job post's format or code, then the model's if it passes `checkSubject`,
 * then `defaultSubject`) and the greeting. The model never writes the
 * recipient or the signature.
 */
export function buildDraft({
  resume,
  job,
  lines,
  modelSubject,
  to,
  includePhone,
  source,
  now,
}: {
  resume: Resume;
  job: EmailJob;
  lines: readonly string[];
  modelSubject?: string | null;
  to: string | null;
  includePhone: boolean;
  source: { kind: "ai" } | { kind: "template"; reason: TemplateReason };
  now: Date;
}): ApplicationEmail {
  const company = job.extraction?.company ?? job.company;
  const choice = recipientChoice(job.description, { company, ownEmail: resume.personal.email });
  const role = job.extraction?.role;
  const subject =
    jobPostSubject(resume, job) ??
    (source.kind === "ai" && modelSubject ? checkSubject(resume, modelSubject, job.extraction) : null) ??
    defaultSubject({ name: resume.personal.fullName, role });
  return ApplicationEmailSchema.parse({
    v: APPLICATION_EMAIL_VERSION,
    jobId: job.id,
    to: recipientForDraft(to, choice),
    subject,
    body: bodyFromLines(lines),
    includePhone,
    source: source.kind,
    ...(source.kind === "template" ? { templateReason: source.reason } : {}),
    createdAt: now.toISOString(),
    editedAt: null,
  });
}
