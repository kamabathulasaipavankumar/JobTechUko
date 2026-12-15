import type { Resume } from "../schemas/resume";
import { checkExperience, parseExperienceTerm, resumeExperience, type ExperienceCheck, type ExperienceRequirement } from "./experience";
import { classifyJobTerm } from "./classify";
import type { JobExtraction } from "./job";
import {
  degreeToken,
  findTerm,
  isAnyDegreeTerm,
  isDegreeTerm,
  normalizeTerm,
  isSoftSkill,
  resumePlaces,
  termAlternatives,
  termKey,
  textHasTerm,
  type ResumePlace,
} from "./terms";

/**
 * The match score (Step 2.5): how well a resume covers a JD's terms, computed
 * in code from the extracted terms (never a number the AI makes up).
 *
 *   score = round(100 x sum(weight x credit) / sum(weight))
 *
 * - weight: must-have 3, keyword 2, nice-to-have 1 (a term listed twice counts
 *   once, in its highest group)
 * - credit: 1 when the term is in Skills, the headline or the summary (where a
 *   recruiter or ATS looks first); 0.6 when it's only elsewhere (bullets, tech
 *   stacks, descriptions, certifications); 0 when it's missing. Any spelling
 *   in TERM_ALIASES counts ("REST APIs" for "RESTful services").
 * - soft skills (SOFT_SKILLS: "team player", "communication") and generic
 *   process words (GENERIC_WORDS: "security", "best practices", "Agile
 *   Delivery Team") are never scored; they're listed apart ("Also mentioned").
 * - degrees the JD lists as alternatives ("B.Tech", "BCA", "M.Tech") are ONE
 *   unscored education requirement ("B.Tech / BCA / M.Tech"), met when Education has any of them; "a
 *   bachelor's degree" is met by any undergraduate or postgraduate degree.
 * - alternatives in one term ("CSS3/SCSS", "Jenkins / GitHub Actions / Azure
 *   DevOps", "data visualization libraries (AmCharts, D3.js)"; termAlternatives)
 *   are ONE requirement, met by ANY part; credit is the best part's.
 * - experience requirements ("2+ years frontend development") aren't skills:
 *   never scored, checked against the resume's dates (JobMatch.experience).
 * - fewer than MIN_SCORABLE_TERMS scorable terms: no score ("Not enough
 *   technical terms to score").
 *
 * Bump SCORE_VERSION whenever the formula, the weights, the aliases or the
 * soft-skill list change: stored scores with an older version are recomputed
 * (or labelled as such).
 */
// 2: "React JS" / "Node JS" spellings match; 3: generic words unscored, degree alternatives one term;
// 4: alternatives ("CSS3/SCSS") met by any part, longest match first ("React" not inside "React Testing
// Library"), word forms of concept words, ways of working unscored, experience requirements apart;
// 5: business words unscored ("content planning", "asset management", "AI-driven workflows", "scalable services");
// 6: people, places and products unscored ("US stakeholders", "distributed delivery teams", "Customer self-service portals").
// 7: job duties unscored ("L3 support", "24x7 on-call", "P1/P2 incidents", "backend REST services").
// 8: only deterministic skill matches score. Duties, education and experience are separate.
// 9: an unlisted product-shaped name ("Storyblok", "Tally ERP", "SAP FICO") is a skill again.
export const SCORE_VERSION = 9;
export const MIN_SCORABLE_TERMS = 3;
export const TERM_WEIGHTS = Object.freeze({ mustHave: 3, keyword: 2, niceToHave: 1 });
export const PLACE_CREDIT = Object.freeze({ prominent: 1, other: 0.6 });

export type TermGroup = keyof typeof TERM_WEIGHTS;

export type MatchedTerm = {
  term: string;
  key: string;
  /** Individual skill alternatives that satisfy this term. */
  spellings: string[];
  group: TermGroup;
  weight: number;
  /** 1, 0.6 or 0. */
  credit: number;
  places: ResumePlace[];
};

export type JobMatch = {
  version: number;
  /** 0-100, or null when there are fewer than MIN_SCORABLE_TERMS scorable terms. */
  score: number | null;
  /** Scorable terms, must-haves first. */
  terms: MatchedTerm[];
  duties: string[];
  experienceHints: string[];
  education: { term: string; met: boolean } | null;
  /** Soft skills from the JD (never scored), with where the resume mentions them. */
  soft: Array<{ term: string; places: ResumePlace[] }>;
  /** Other terms, including titles, domains and unknown phrases (never scored). */
  generic: Array<{ term: string; places: ResumePlace[] }>;
  /** Years-of-experience requirements against the resume's dates (never scored). */
  experience: ExperienceCheck[];
};

/** One scorable JD term: its label, key, group and every spelling that meets it. */
export type JobTerm = { term: string; key: string; group: TermGroup; spellings: string[] };

/** Does the resume mention this JD term (any of its spellings)? */
export function resumeHasJobTerm(resume: Resume, term: Pick<JobTerm, "spellings">): boolean {
  const places = resumePlaces(resume);
  return term.spellings.some((s) => findTerm(places, s).length > 0);
}

/** Does `text` mention this JD term (any of its spellings)? */
export function textHasJobTerm(text: string, term: Pick<JobTerm, "spellings">): boolean {
  return term.spellings.some((s) => textHasTerm(text, s));
}

/**
 * The JD's terms in scoring order, one per key; soft skills, generic words and
 * experience requirements ("2+ years frontend development", in a term list or
 * in `extraction.experience`) apart; degrees as one term.
 */
export function jobTerms(extraction: JobExtraction) {
  const seen = new Set<string>();
  const experience: ExperienceRequirement[] = [];
  const addExperience = (r: ExperienceRequirement) => {
    const same = (a: string | null) => (a ?? "").toLowerCase().replace(/\s+/g, " ");
    if (!experience.some((e) => e.minYears === r.minYears && same(e.area) === same(r.area))) experience.push(r);
  };
  for (const r of extraction.experience ?? []) addExperience(r);
  const scorable: JobTerm[] = [];
  const soft: string[] = [];
  const generic: string[] = [];
  const duties: string[] = [];
  const experienceHints: string[] = [];
  let degree: JobTerm | null = null;
  const lists: Array<[TermGroup, readonly string[]]> = [
    ["mustHave", extraction.mustHave],
    ["keyword", extraction.keywords],
    ["niceToHave", extraction.niceToHave],
  ];
  for (const [group, list] of lists) {
    for (const term of list) {
      const key = termKey(term);
      const parts = termAlternatives(term);
      // A term already listed, or one of whose alternatives is ("accessible" after "Accessibility (WCAG)").
      const kind = classifyJobTerm(term);
      const keys = kind === "skill" ? [key, ...parts.map(termKey)] : [key];
      if (!key || keys.some((k) => seen.has(k))) continue;
      for (const k of keys) seen.add(k);
      const years = parseExperienceTerm(term);
      if (years) addExperience(years);
      else if (isSoftSkill(term)) soft.push(term);
      else if (kind === "duty") duties.push(term);
      else if (kind === "years") experienceHints.push(term);
      else if (parts.every(isDegreeTerm)) {
        // "B.E. in Computer Science" is met by a B.E.: the degree is what's checked.
        const spellings = parts.map((p) => (isAnyDegreeTerm(p) ? p : (degreeToken(p) ?? p)));
        if (degree) {
          degree.spellings.push(...spellings);
          degree.term = `${degree.term} / ${term}`;
        } else {
          degree = { term, key: "degree", group, spellings };
        }
      } else if (kind === "skill") scorable.push({ term, key, group, spellings: parts });
      else generic.push(term);
    }
  }
  // Extracted responsibilities are hints only, never evidence of a skill.
  const hints = new Map(duties.map((d) => [normalizeTerm(d), d]));
  for (const line of extraction.responsibilities) {
    if (!seen.has(termKey(line))) hints.set(normalizeTerm(line), line);
  }
  // Keep unscored JD phrases visible to the existing honesty checks. The UI
  // shows duties, education and experience separately, never a second time.
  return {
    scorable, soft, experience, degree, duties: [...hints.values()], experienceHints,
    alsoMentioned: generic,
    generic: [...generic, ...duties, ...experienceHints, ...(degree?.spellings ?? [])],
  };
}

/** Validate the chosen spelling against this stored job, including an individual alternative. */
export function isJobSkill(extraction: JobExtraction, skill: { term: string; jobTerm?: string }): boolean {
  if (classifyJobTerm(skill.term) !== "skill") return false;
  return jobTerms(extraction).scorable.some((t) =>
    (!skill.jobTerm || normalizeTerm(skill.jobTerm) === normalizeTerm(t.term)) &&
    t.spellings.some((s) => normalizeTerm(s) === normalizeTerm(skill.term)),
  );
}

/** Where Education meets a degree requirement (any alternative; "a bachelor's degree" = any UG/PG entry). */
function degreePlaces(resume: Resume, places: readonly ResumePlace[], spellings: readonly string[]): ResumePlace[] {
  const education = places.filter((p) => p.section === "education");
  const found = education.filter((p) => spellings.some((s) => textHasTerm(p.text, s)));
  if (found.length > 0 || !spellings.some(isAnyDegreeTerm)) return found;
  const degreeIds = new Set(resume.education.filter((e) => e.level === "undergraduate" || e.level === "postgraduate").map((e) => e.id));
  return education.filter((p) => p.itemId !== undefined && degreeIds.has(p.itemId));
}

/** `now`: the date a current job is counted up to (experience requirements). */
export function matchJob(resume: Resume, extraction: JobExtraction, now: Date = new Date()): JobMatch {
  const places = resumePlaces(resume);
  const { scorable, soft, alsoMentioned, experience, degree, duties, experienceHints } = jobTerms(extraction);
  const terms = scorable.map(({ term, key, group, spellings }) => {
    // Any alternative meets it: the places of every part that's found.
    const found = places.filter((p) => spellings.some((s) => textHasTerm(p.text, s)));
    const credit = found.length === 0 ? 0 : found.some((p) => p.prominent) ? PLACE_CREDIT.prominent : PLACE_CREDIT.other;
    return { term, key, group, spellings, weight: TERM_WEIGHTS[group], credit, places: found };
  });
  const total = terms.reduce((sum, t) => sum + t.weight, 0);
  const earned = terms.reduce((sum, t) => sum + t.weight * t.credit, 0);
  const score = terms.length < MIN_SCORABLE_TERMS || total === 0 ? null : Math.round((100 * earned) / total);
  const listed = (list: string[]) => list.map((term) => ({ term, places: findTerm(places, term) }));
  const years = experience.length > 0 ? resumeExperience(resume, now) : null;
  return {
    version: SCORE_VERSION,
    score,
    terms,
    duties,
    experienceHints,
    education: degree ? { term: degree.term, met: degreePlaces(resume, places, degree.spellings).length > 0 } : null,
    soft: listed(soft),
    generic: listed(alsoMentioned),
    experience: years ? experience.map((r) => checkExperience(r, years)) : [],
  };
}

/** Below this share of must-haves found, tailoring can't do much: the page says so (lowMatch). */
export const LOW_MATCH_COVERAGE = 0.4;

/**
 * "Low match": fewer than 40% of the job's must-haves are in the resume.
 * Returns the first three missing ones (the JD's order), or null.
 */
export function lowMatch(match: Pick<JobMatch, "terms">): { missing: string[]; coverage: number } | null {
  const must = match.terms.filter((t) => t.group === "mustHave");
  if (must.length === 0) return null;
  const coverage = must.filter((t) => t.credit > 0).length / must.length;
  if (coverage >= LOW_MATCH_COVERAGE) return null;
  return { missing: must.filter((t) => t.credit === 0).slice(0, 3).map((t) => t.term), coverage };
}

/** "Low match: this job's must-haves (A, B and C) aren't in your resume. …" */
export function lowMatchMessage(missing: readonly string[]): string {
  const names = missing.length <= 1 ? (missing[0] ?? "") : `${missing.slice(0, -1).join(", ")} and ${missing[missing.length - 1]}`;
  return `Low match: this job's must-haves (${names}) aren't in your resume. Tailoring can only reword what you have.`;
}

/** Match bands for the ring (the same three colours as the ATS score; the label is always shown as text). */
export const MATCH_BANDS = Object.freeze({ strong: 70, good: 45 });
export function matchBand(score: number): "needs_work" | "good" | "strong" {
  return score >= MATCH_BANDS.strong ? "strong" : score >= MATCH_BANDS.good ? "good" : "needs_work";
}
export const MATCH_BAND_LABEL = Object.freeze({ needs_work: "Low match", good: "Fair match", strong: "Strong match" });

/** Where a term gained credit between two versions of a resume (for "Added to summary"). */
export type TermGain = { key: string; term: string; from: number; to: number; via: "headline" | "summary" | "skills" | "elsewhere" };

/**
 * Terms whose credit went up from `before` to `after`, and the prominent place
 * that newly holds them. Lets the breakdown say "Added to summary", so a gain
 * from rewording the summary or headline is visible as such.
 */
export function matchGains(before: JobMatch, after: JobMatch): TermGain[] {
  const old = new Map(before.terms.map((t) => [t.key, t]));
  const gains: TermGain[] = [];
  for (const t of after.terms) {
    const prev = old.get(t.key);
    if (!prev || t.credit <= prev.credit) continue;
    const had = new Set(prev.places.map((p) => p.section));
    const fresh = t.places.find((p) => p.prominent && !had.has(p.section)) ?? t.places.find((p) => !had.has(p.section));
    const via = fresh?.section === "personal" ? "headline" : fresh?.section === "summary" ? "summary" : fresh?.section === "skills" ? "skills" : "elsewhere";
    gains.push({ key: t.key, term: t.term, from: prev.credit, to: t.credit, via });
  }
  return gains;
}
