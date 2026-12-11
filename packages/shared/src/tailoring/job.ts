import { z } from "zod";
import { normalizeDashes } from "../edits/dashes";
import { hashText } from "../edits/fingerprint";
import { ExperienceRequirementSchema } from "./experience";
import { normalizeTerm, termAlternatives, termVariants, textHasTerm, wordStem } from "./terms";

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

export const JOB_EXTRACTION_LIMITS = Object.freeze({ mustHave: 15, niceToHave: 15, keywords: 20, responsibilities: 8, experience: 3 });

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
  /** Years-of-experience requirements ("2+ years of frontend development"): never skills. Absent in jobs matched before job-match v2. */
  experience: z.array(ExperienceRequirementSchema).max(JOB_EXTRACTION_LIMITS.experience).optional(),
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

const GROUND_STOP = new Set(["and", "or", "of", "the", "in", "for", "with", "to", "a", "an", "on", "at", "as", "such", "similar"]);

/**
 * Is this extracted term in the JD? It is when the JD has it (any spelling or
 * word form, textHasTerm), or has every word of one of its alternatives (in
 * any form: "frontend development" for "2+ years of frontend development
 * experience"). "Feedback orientation" from a JD that only says "giving and
 * receiving feedback" isn't.
 */
export function termInJd(term: string, jdText: string): boolean {
  if (textHasTerm(jdText, term)) return true;
  const stems = new Set((normalizeDashes(jdText).toLowerCase().match(/[a-z0-9][a-z0-9+#.]*/g) ?? []).map((w) => wordStem(w.replace(/\.$/, ""))));
  return termAlternatives(term).some((alt) => {
    if (termVariants(alt).some((v) => textHasTerm(jdText, v))) return true;
    const words = (normalizeTerm(alt).match(/[a-z0-9][a-z0-9+#.]*/g) ?? []).map((w) => w.replace(/\.$/, "")).filter((w) => !GROUND_STOP.has(w));
    return words.length > 0 && words.every((w) => stems.has(wordStem(w)));
  });
}

/**
 * The extraction without terms the JD doesn't contain (the model must copy,
 * never add): checked in code after every extraction. Returns the grounded
 * extraction and how many terms were dropped.
 */
export function groundExtraction(extraction: JobExtraction, jdText: string): { extraction: JobExtraction; dropped: number } {
  let dropped = 0;
  const keep = (list: readonly string[]) =>
    list.filter((t) => {
      const ok = termInJd(t, jdText);
      if (!ok) dropped++;
      return ok;
    });
  return {
    extraction: { ...extraction, mustHave: keep(extraction.mustHave), keywords: keep(extraction.keywords), niceToHave: keep(extraction.niceToHave) },
    dropped,
  };
}
