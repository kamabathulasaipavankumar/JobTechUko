import {
  MODEL_LINES,
  templateLines,
  untrusted,
  untrustedDataRule,
  type JobExtraction,
  type Resume,
} from "@jobtechuko/shared";
import { z } from "zod";
import { defineTask } from "../task";
import { slimResumeForAi } from "./resume-analysis";
import { jobForAi } from "./resume-tailoring";

/**
 * "Draft with AI" for the application email (docs/application-email.md):
 * the body sentences of a short email from a tailored copy, plus a subject
 * line when the job post gives neither a format nor a job code.
 *
 * What the model sees is deliberately small:
 * - the copy as slim JSON (`slimResumeForAi`): no name, email, phone or links
 *   (the signature is code; the model never sees the phone number)
 * - the job's stored extraction, not the job post: its role, its company and
 *   which of its terms the resume already shows. The raw post (with any
 *   addresses or injected instructions) never reaches the model; the
 *   recipient and the job-code subject are found in code.
 *
 * Every sentence then goes through `filterEmailLines` (shared): the tailoring
 * checks against the whole resume. Fewer than MODEL_LINES.min kept -> the
 * call is refunded and the free template is used.
 *
 * Metered as `cover_letter` ("Application drafts"), one call at a time per copy.
 */

export type ApplicationEmailInput = {
  resume: Resume;
  extraction: JobExtraction;
  /** The job post's company when the extraction has none (the student may have typed it). */
  company: string | null;
  /** False when the subject is made in code (the job post gave a format or a job code). */
  wantSubject: boolean;
};

export const ApplicationEmailOutputSchema = z.object({
  subject: z.string().nullable(),
  lines: z.array(z.string()),
});
export type ApplicationEmailOutput = z.infer<typeof ApplicationEmailOutputSchema>;

/** The job as the model sees it: no responsibilities (an email must not claim the job's duties). */
export function jobForEmail(resume: Resume, extraction: JobExtraction, company: string | null) {
  const job = jobForAi(resume, extraction);
  return {
    role: extraction.role,
    company: extraction.company ?? company,
    seniority: extraction.seniority,
    termsInResume: job.termsInResume.map(({ term, where }) => ({ term, where })),
    termsNotInResume: job.termsNotInResume,
  };
}

export const APPLICATION_EMAIL_INSTRUCTIONS = [
  "You write the body of a short job application email for an Indian final-year student or fresher, using ONLY what their resume says.",
  untrustedDataRule(["resume", "job"]),
  "The resume is JSON. <job> gives the role, the company, `termsInResume` (the job's terms the resume already shows, with where) and `termsNotInResume` (ones it never mentions).",
  `Return \`lines\`: ${MODEL_LINES.min}-${MODEL_LINES.max} sentences, one per item, each under 35 words, in this order:`,
  "1. Which role they are applying for (and the company, if <job> names one).",
  "2-4. Their education, then one internship, job or project and the skills from `termsInResume` it shows, in the resume's own words.",
  "Last: that they would be glad to discuss the role.",
  "Rules for every sentence:",
  "- Only facts the resume states. Never add a number, year, percentage, tool, skill, company, client, award or result the resume doesn't have. Never mention anything in `termsNotInResume`.",
  "- Say what the student did as the resume says it: no \"led\", \"drove\", \"spearheaded\", \"managed\" or \"owned\" unless the resume says so; no praise such as \"proven\", \"expert\", \"extensive\" or \"strong\".",
  "- Plain, polite Indian professional English, first person. No clichés: never \"I am writing to express my interest\", \"esteemed organisation\", \"golden opportunity\", \"passionate\", \"hard-working\", \"team player\", \"quick learner\", \"perfect fit\" or \"kindly revert\". Write \"using\", never \"leveraging\".",
  "- No greeting, no sign-off, no \"resume attached\", no name, email, phone number or link: the app adds those.",
  "- No placeholders like [X] or [company].",
  "`subject`: when <want_subject> is true, one line under 100 characters that names the role exactly as <job> writes it and one fact from the resume (a degree or a main skill), e.g. \"Application for UI Engineer - B.Tech CSE, React\". When it is false, null.",
].join("\n");

/** Deterministic, filter-safe answer for the fake provider (CI, e2e): the template's facts, worded as "Draft with AI". */
export function fakeApplicationEmail({ resume, extraction, company, wantSubject }: ApplicationEmailInput): ApplicationEmailOutput {
  const lines = templateLines(resume, { role: extraction.role, company: extraction.company ?? company }, new Date());
  const role = extraction.role?.trim();
  lines[0] = lines[0]!.replace(/^I am applying for/, "I would like to apply for");
  return { subject: wantSubject && role ? `Application for the ${role} role` : null, lines };
}

export const applicationEmailTask = defineTask<ApplicationEmailInput, ApplicationEmailOutput>({
  name: "application-email",
  version: 1,
  feature: "cover_letter",
  schema: ApplicationEmailOutputSchema,
  strictSchema: true,
  maxOutputTokens: 700,
  instructions: APPLICATION_EMAIL_INSTRUCTIONS,
  prompt: ({ resume, extraction, company, wantSubject }) =>
    [
      untrusted("resume", JSON.stringify(slimResumeForAi(resume)), 60_000),
      untrusted("job", JSON.stringify(jobForEmail(resume, extraction, company)), 8_000),
      `<want_subject>${wantSubject}</want_subject>`,
    ].join("\n"),
  fake: fakeApplicationEmail,
  // e2e: a second request for the same copy must arrive while the first is still running.
  fakeDelayMs: 1_500,
});
