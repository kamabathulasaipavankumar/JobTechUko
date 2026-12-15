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
  /** Where the job is, when the model put it after the company ("Example Systems, Bengaluru"): split off by splitCompanyLocation. */
  location: z.string().trim().min(1).max(100).nullable().optional(),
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

/** Places a JD puts after the company name: Indian cities and states, India, and work modes. Lowercase. */
const LOCATION_WORDS = new Set([
  "bengaluru", "bangalore", "hyderabad", "secunderabad", "chennai", "mumbai", "navi mumbai", "pune", "delhi", "new delhi", "delhi ncr", "ncr",
  "gurugram", "gurgaon", "noida", "greater noida", "faridabad", "ghaziabad", "kolkata", "ahmedabad", "gandhinagar", "kochi", "cochin",
  "coimbatore", "madurai", "jaipur", "chandigarh", "mohali", "indore", "bhopal", "thiruvananthapuram", "trivandrum", "mysuru", "mysore",
  "mangaluru", "mangalore", "nagpur", "nashik", "lucknow", "kanpur", "bhubaneswar", "visakhapatnam", "vizag", "vijayawada", "vadodara",
  "surat", "goa", "patna", "ranchi", "guwahati", "dehradun", "hubli", "belgaum", "belagavi", "tiruchirappalli", "trichy", "warangal",
  "karnataka", "telangana", "tamil nadu", "maharashtra", "kerala", "andhra pradesh", "gujarat", "west bengal", "uttar pradesh",
  "haryana", "rajasthan", "punjab", "odisha", "madhya pradesh", "bihar", "jharkhand", "assam", "uttarakhand",
  "india", "remote", "hybrid", "on-site", "onsite", "work from home", "wfh", "pan india", "multiple locations",
]);

/** Is this only places or work modes ("Bengaluru", "Hyderabad, India", "Remote")? */
export const isLocation = (part: string) => {
  const pieces = part.split(/\s*(?:,|\/|\band\b|&)\s*/).map((p) => p.toLowerCase().replace(/[.\s]+$/, "").trim()).filter(Boolean);
  return pieces.length > 0 && pieces.every((p) => LOCATION_WORDS.has(p));
};

/**
 * "Example Systems Pvt Ltd, Bengaluru" -> company "Example Systems Pvt Ltd",
 * location "Bengaluru". Strips trailing location parts after ",", " - ",
 * "|", "·" or in parentheses ("- Hyderabad, India", "(Remote)"), only when
 * every word of the part is a known place or work mode; a company named
 * after a place ("Bangalore Robotics") keeps its name.
 */
export function splitCompanyLocation(company: string): { company: string; location: string | null } {
  let name = normalizeDashes(company).trim();
  const places: string[] = [];
  for (;;) {
    const paren = name.match(/^(.+?)\s*\(([^()]+)\)$/);
    if (paren && isLocation(paren[2]!)) {
      places.unshift(paren[2]!.trim());
      name = paren[1]!.trim();
      continue;
    }
    // The longest trailing part after one separator that is all places: ", Hyderabad, India" as one.
    const seps = [...name.matchAll(/\s*(?:,|\s-\s|\s\|\s|\s·\s)\s*/g)];
    const cut = seps.find((m) => isLocation(name.slice(m.index + m[0].length)));
    if (!cut || cut.index === 0) break;
    places.unshift(name.slice(cut.index + cut[0].length).trim());
    name = name.slice(0, cut.index).trim();
  }
  return { company: name, location: places.length > 0 ? places.join(", ").slice(0, 100) : null };
}

/**
 * The extraction without terms the JD doesn't contain (the model must copy,
 * never add), and with the company's name only (splitCompanyLocation):
 * checked in code after every extraction, fresh or stored. Returns the grounded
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
  // The company name only: a location the model appended moves to `location`.
  const split = extraction.company ? splitCompanyLocation(extraction.company) : null;
  const place = split?.company ? { company: split.company, location: extraction.location ?? split.location } : {};
  return {
    extraction: { ...extraction, ...place, mustHave: keep(extraction.mustHave), keywords: keep(extraction.keywords), niceToHave: keep(extraction.niceToHave) },
    dropped,
  };
}
