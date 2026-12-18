import {
  employerName,
  isExperienced,
  MODEL_LINES,
  newestFirst,
  statedYears,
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
 * the body sentences of a short email from a tailored copy. The subject, the
 * greeting, the recipient and the signature are code.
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

function withEmployerNames(resume: Resume): Resume {
  return {
    ...resume,
    experience: resume.experience.map(entry => ({ ...entry, organization: employerName(entry) })),
  };
}

export function resumeForApplication(resume: Resume) {
  return slimResumeForAi(withEmployerNames(resume));
}

export type ApplicationEmailInput = {
  resume: Resume;
  extraction: JobExtraction;
  /** The job post's company when the extraction has none (the student may have typed it). */
  company: string | null;
};

export const ApplicationEmailOutputSchema = z.object({
  lines: z.array(z.string()),
});
export type ApplicationEmailOutput = z.infer<typeof ApplicationEmailOutputSchema>;

/** The job as the model sees it: no responsibilities (an email must not claim the job's duties). */
export function jobForEmail(resume: Resume, extraction: JobExtraction, company: string | null) {
  const job = jobForAi(withEmployerNames(resume), extraction);
  return {
    role: extraction.role,
    company: extraction.company ?? company,
    seniority: extraction.seniority,
    termsInResume: job.termsInResume.map(({ term, where }) => ({ term, where })),
    termsNotInResume: job.termsNotInResume,
  };
}

/**
 * What code already knows about the candidate, so the model doesn't have to
 * work it out: fresher or experienced (work beyond internships), the years of
 * experience the resume itself states (as written, or null: never computed)
 * and the roles newest first.
 */
export function candidateForEmail(resume: Resume) {
  return {
    kind: isExperienced(resume) ? "experienced" : "fresher",
    yearsStated: statedYears(resume),
    rolesNewestFirst: newestFirst(resume.experience).map((e) => ({
      role: e.role,
      organization: employerName(e),
      type: e.type,
      current: Boolean(e.dates?.current),
    })),
  };
}

export const APPLICATION_EMAIL_INSTRUCTIONS = [
  "You write the body of a short job application email for an Indian job seeker (a final-year student, a fresher or an experienced professional), using ONLY what their resume says.",
  untrustedDataRule(["resume", "job", "candidate"]),
  "The resume is JSON. <job> gives the role, the company, `termsInResume` (the job's terms the resume already shows, with where) and `termsNotInResume` (ones it never mentions). <candidate> gives `kind` (\"experienced\" when they have work beyond internships, else \"fresher\"), `yearsStated` (the years of experience the resume itself states, as written, or null) and `rolesNewestFirst`.",
  `Return \`lines\`: ${MODEL_LINES.min}-${MODEL_LINES.max} sentences, one per item, each under 35 words, in this order:`,
  "1. Which role they are applying for (and the company, if <job> names one). When `kind` is \"experienced\", open with their most recent role from `rolesNewestFirst`, and with `yearsStated` exactly as written only when it isn't null. Never work out years from dates.",
  "2-4. Experienced: their roles newest first, always the current or most recent one; an internship only if there is room; no degree or college. Fresher: their education, then one internship, job or project.",
  "In these sentences, name at most 2 terms from `termsInResume` per sentence, each one from a real bullet or project of the role or project that sentence is about. No lists of skills.",
  "Last: that they would be glad to discuss the role.",
  "Rules for every sentence:",
  "- Only facts the resume states. Never add a number, year, percentage, tool, skill, company, client, award or result the resume doesn't have. Never mention anything in `termsNotInResume`.",
  "- Say what the student did as the resume says it: no \"led\", \"drove\", \"spearheaded\", \"managed\" or \"owned\" unless the resume says so; no praise such as \"proven\", \"expert\", \"extensive\" or \"strong\".",
  "- Plain, polite Indian professional English, first person. No clichés: never \"I am writing to express my interest\", \"esteemed organisation\", \"golden opportunity\", \"passionate\", \"hard-working\", \"team player\", \"quick learner\", \"perfect fit\" or \"kindly revert\". Write \"using\", never \"leveraging\".",
  "- No greeting, no sign-off, no subject, no \"resume attached\", no name, email, phone number or link: the app adds those.",
  "- No placeholders like [X] or [company].",
].join("\n");

/** Deterministic, filter-safe answer for the fake provider (CI, e2e): the template's facts, worded as "Draft with AI". */
export function fakeApplicationEmail({ resume, extraction, company }: ApplicationEmailInput): ApplicationEmailOutput {
  const lines = templateLines(resume, { ...extraction, company: extraction.company ?? company }, new Date());
  lines[0] = lines[0]!.replace(/\bI am applying for/, "I would like to apply for");
  return { lines };
}

export const applicationEmailTask = defineTask<ApplicationEmailInput, ApplicationEmailOutput>({
  name: "application-email",
  // v2: no subject (always code). v3: experienced candidates (years as stated, latest role first), <candidate>.
  version: 4,
  feature: "cover_letter",
  schema: ApplicationEmailOutputSchema,
  strictSchema: true,
  maxOutputTokens: 700,
  instructions: APPLICATION_EMAIL_INSTRUCTIONS,
  prompt: ({ resume, extraction, company }) =>
    [
      untrusted("resume", JSON.stringify(resumeForApplication(resume)), 60_000),
      untrusted("job", JSON.stringify(jobForEmail(resume, extraction, company)), 8_000),
      untrusted("candidate", JSON.stringify(candidateForEmail(resume)), 4_000),
    ].join("\n"),
  fake: fakeApplicationEmail,
  // e2e: a second request for the same copy must arrive while the first is still running.
  fakeDelayMs: 1_500,
});
