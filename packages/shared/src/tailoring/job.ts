import { z } from "zod";
import { normalizeDashes } from "../edits/dashes";
import { hashText } from "../edits/fingerprint";

/**
 * A job description (JD) pasted by the student, and what the AI extracts from
 * it (Step 2.5). The JD is UNTRUSTED text: it only ever reaches a model inside
 * an untrusted() data tag, and nothing from it is used as an instruction.
 */

/** Below this the paste is a title or a fragment: ask for the full description (no AI call). */
export const JD_MIN_CHARS = 300;
/** Upper bound on a pasted JD (zod, the route and the jobs.description check). */
export const JD_MAX_CHARS = 15_000;

const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} can be at most ${max} characters.`)
    .optional()
    .transform((v) => (v ? v : undefined));

/** What the student types on the tailoring screen. */
export const JobInputSchema = z.object({
  description: z
    .string()
    .trim()
    .min(1, "Paste the job description.")
    .min(JD_MIN_CHARS, "That looks too short to be a job description. Paste the full description (responsibilities and requirements).")
    .max(JD_MAX_CHARS, `Job descriptions can be at most ${JD_MAX_CHARS.toLocaleString("en-IN")} characters. Remove the parts about the company or benefits.`),
  title: optionalText(200, "Job title"),
  company: optionalText(150, "Company"),
});
export type JobInput = z.input<typeof JobInputSchema>;

/** The JD for comparison: lowercase, dash look-alikes as "-", whitespace collapsed. */
export function normalizeJdText(text: string): string {
  return normalizeDashes(text).toLowerCase().replace(/\s+/g, " ").trim();
}

/** Same JD = same job: the key unique per user in `jobs.description_hash`. */
export function jdHash(text: string): string {
  return hashText(normalizeJdText(text));
}

export const SENIORITIES = ["internship", "fresher", "junior", "mid", "senior", "unspecified"] as const;
export const SenioritySchema = z.enum(SENIORITIES);
export type Seniority = z.infer<typeof SenioritySchema>;

/** One skill, tool or keyword from the JD ("React", "REST APIs", "AutoCAD"). */
const term = z.string().trim().min(1).max(60);

export const JOB_EXTRACTION_LIMITS = Object.freeze({ mustHave: 15, niceToHave: 15, keywords: 20, responsibilities: 8 });

/**
 * What the Match step's model returns for a JD (validated with zod).
 * `isJobDescription: false` = the text isn't a usable JD (navigation junk, an
 * unsupported language, a cover letter): the app says so and stops.
 */
export const JobExtractionSchema = z.object({
  isJobDescription: z.boolean(),
  role: z.string().trim().min(1).max(100).nullable(),
  company: z.string().trim().min(1).max(150).nullable(),
  seniority: SenioritySchema,
  mustHave: z.array(term).max(JOB_EXTRACTION_LIMITS.mustHave),
  niceToHave: z.array(term).max(JOB_EXTRACTION_LIMITS.niceToHave),
  responsibilities: z.array(z.string().trim().min(1).max(200)).max(JOB_EXTRACTION_LIMITS.responsibilities),
  keywords: z.array(term).max(JOB_EXTRACTION_LIMITS.keywords),
});
export type JobExtraction = z.infer<typeof JobExtractionSchema>;

/** Stored in `jobs.analysis`: the extraction plus when and by which prompt version it was made. */
export const StoredJobAnalysisSchema = z.object({
  v: z.literal(1),
  extraction: JobExtractionSchema,
  promptVersion: z.number().int().min(1),
  createdAt: z.iso.datetime(),
});
export type StoredJobAnalysis = z.infer<typeof StoredJobAnalysisSchema>;

/**
 * Tidies a valid extraction: drops repeats (case-insensitive) within and
 * across lists (must-have wins over keyword, keyword over nice-to-have) and
 * empty strings. Pure; the result still matches JobExtractionSchema.
 */
export function cleanExtraction(extraction: JobExtraction): JobExtraction {
  const seen = new Set<string>();
  const unique = (list: readonly string[]) =>
    list.filter((t) => {
      const key = normalizeJdText(t);
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  const mustHave = unique(extraction.mustHave);
  const keywords = unique(extraction.keywords);
  const niceToHave = unique(extraction.niceToHave);
  return { ...extraction, mustHave, keywords, niceToHave };
}
