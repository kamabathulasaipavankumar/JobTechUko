import type { Resume } from "../schemas/resume";
import type { JobExtraction } from "./job";
import { findTerm, isSoftSkill, resumePlaces, termKey, type ResumePlace } from "./terms";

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
 * - soft skills (SOFT_SKILLS: "team player", "communication") are never
 *   scored; they're listed apart.
 * - fewer than MIN_SCORABLE_TERMS scorable terms: no score ("Not enough
 *   technical terms to score").
 *
 * Bump SCORE_VERSION whenever the formula, the weights, the aliases or the
 * soft-skill list change: stored scores with an older version are recomputed
 * (or labelled as such).
 */
export const SCORE_VERSION = 2; // 2: "React JS" / "Node JS" spellings match
export const MIN_SCORABLE_TERMS = 3;
export const TERM_WEIGHTS = Object.freeze({ mustHave: 3, keyword: 2, niceToHave: 1 });
export const PLACE_CREDIT = Object.freeze({ prominent: 1, other: 0.6 });

export type TermGroup = keyof typeof TERM_WEIGHTS;

export type MatchedTerm = {
  term: string;
  key: string;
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
  /** Soft skills from the JD (never scored), with where the resume mentions them. */
  soft: Array<{ term: string; places: ResumePlace[] }>;
};

/** The JD's terms in scoring order, one per key, soft skills apart. */
export function jobTerms(extraction: JobExtraction): { scorable: Array<{ term: string; key: string; group: TermGroup }>; soft: string[] } {
  const seen = new Set<string>();
  const scorable: Array<{ term: string; key: string; group: TermGroup }> = [];
  const soft: string[] = [];
  const lists: Array<[TermGroup, readonly string[]]> = [
    ["mustHave", extraction.mustHave],
    ["keyword", extraction.keywords],
    ["niceToHave", extraction.niceToHave],
  ];
  for (const [group, list] of lists) {
    for (const term of list) {
      const key = termKey(term);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      if (isSoftSkill(term)) soft.push(term);
      else scorable.push({ term, key, group });
    }
  }
  return { scorable, soft };
}

export function matchJob(resume: Resume, extraction: JobExtraction): JobMatch {
  const places = resumePlaces(resume);
  const { scorable, soft } = jobTerms(extraction);
  const terms = scorable.map(({ term, key, group }) => {
    const found = findTerm(places, term);
    const credit = found.length === 0 ? 0 : found.some((p) => p.prominent) ? PLACE_CREDIT.prominent : PLACE_CREDIT.other;
    return { term, key, group, weight: TERM_WEIGHTS[group], credit, places: found };
  });
  const total = terms.reduce((sum, t) => sum + t.weight, 0);
  const earned = terms.reduce((sum, t) => sum + t.weight * t.credit, 0);
  const score = terms.length < MIN_SCORABLE_TERMS || total === 0 ? null : Math.round((100 * earned) / total);
  return { version: SCORE_VERSION, score, terms, soft: soft.map((term) => ({ term, places: findTerm(places, term) })) };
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
