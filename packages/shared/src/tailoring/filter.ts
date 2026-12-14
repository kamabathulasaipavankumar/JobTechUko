import { postFilterAnalysis, type AnalysisWireDrops, type ExtraDrop, type FilterOptions } from "../ai/suggestion-filter";
import type { AnalysisSuggestion } from "../ai/analysis";
import type { TextResumeEdit } from "../edits/schema";
import type { Resume } from "../schemas/resume";
import type { JobExtraction } from "./job";
import { jobTerms, textHasJobTerm } from "./match";
import { corpusOf, corpusSupportsTerm, resumeCorpus } from "../edits/never-invent";
import { sameText } from "../edits/same-text";
import { entryOf } from "../edits/never-drop";
import { responsibilityLeaks } from "./responsibilities";
import { unstatedYears as unstatedYearsIn } from "../edits/years-claims";
import { resumeHasTerm, termAlternatives, termVariants, textHasTerm } from "./terms";

/**
 * The tailoring post-filter: every check the analysis uses (never-invent,
 * never-drop, unverified outcome, unverified praise, added item, bad rewrite,
 * duplicates, the cap), plus two of its own, run before never-invent so their
 * drops are counted under their own reason:
 * - jdSkillNotInResume: the new text names a skill, tool, way of working or
 *   soft skill from the JD that the resume doesn't mention anywhere (any
 *   spelling in TERM_ALIASES, any word form of a concept). The JD
 *   may supply WORDING for what the resume already says ("REST APIs" ->
 *   "RESTful services"), never a new skill.
 * - jdStuffing: a headline with more than 3, or a summary with more than 10,
 *   distinct JD terms, or a summary clause that lists 5+ bare JD terms.
 * - jdResponsibility: the new text adds a phrase from the JD's
 *   responsibilities (3 content words in order, light stemming) that the
 *   entry (the whole resume for the summary / headline) doesn't support:
 *   ", handling loading and error states" (responsibilities.ts).
 * - years of experience the resume doesn't state in the same form ("10 years
 *   of experience", "3 years" for "about 3 years"): counted as
 *   neverInventNumber (unstatedYears, edits/years-claims.ts).
 * The job's role title may appear in a headline or summary ("Aspiring
 * Frontend Developer"); the company name may not (never-invent catches it).
 */

export const JD_TERM_LIMITS = Object.freeze({ headline: 3, summary: 10 });
/** A summary clause listing this many bare JD terms ("JavaScript, TypeScript, HTML5, CSS3 and React") is a keyword list. */
export const JD_LIST_RUN = 5;

/** The most bare JD terms in one clause, separated only by commas or "and" (a keyword list, not a sentence). */
export function jdListRun(text: string, extraction: JobExtraction): number {
  const { scorable } = jobTerms(extraction);
  let most = 0;
  for (const clause of text.split(/[.;:]\s/)) {
    const bare = clause
      .split(/,|\band\b|&/)
      .map((p) => p.trim())
      .filter((p) => p && scorable.some((t) => t.spellings.some((sp) => textHasTerm(p, sp) && p.split(/\s+/).length <= sp.split(/\s+/).length + 1)));
    most = Math.max(most, bare.length);
  }
  return most;
}

/** Distinct JD terms (scorable, soft skills and generic words) that appear in `text`. */
export function jdTermsIn(text: string, extraction: JobExtraction): string[] {
  const { scorable, soft, generic } = jobTerms(extraction);
  return [...scorable.filter((t) => textHasJobTerm(text, t)).map((t) => t.term), ...[...soft, ...generic].filter((t) => textHasTerm(text, t))];
}

/**
 * JD terms in `text` that the resume doesn't mention anywhere: skills and
 * tools, and also the unscored ones ("profiling", "Agile", "code reviews",
 * "communication"): saying the student did them is a claim the resume
 * doesn't make.
 */
export function jdSkillsNotInResume(resume: Resume, text: string, extraction: JobExtraction): string[] {
  const { scorable, soft, generic } = jobTerms(extraction);
  return [...scorable.flatMap((t) => t.spellings), ...generic, ...soft].filter((t) => textHasTerm(text, t) && !resumeHasTerm(resume, t));
}

/**
 * "10 years of experience", "3+ yrs": years claimed in `text` that the resume
 * doesn't make in the same form (never-invent runs this for every proposal;
 * it runs here first so a job's "2+ years" is reported before the JD terms).
 */
export function unstatedYears(resume: Resume, text: string): string[] {
  return unstatedYearsIn(text, resumeCorpus(resume));
}

/** The tailoring checks for one proposal, with the terms that failed: the first that fails. */
export function tailoringDropReason(resume: Resume, edit: TextResumeEdit, extraction: JobExtraction): ExtraDrop | null {
  return tailoringDropReasons(resume, edit, extraction)[0] ?? null;
}

/** Every tailoring check that fails on one proposal, in order. */
export function tailoringDropReasons(resume: Resume, edit: TextResumeEdit, extraction: JobExtraction): ExtraDrop[] {
  if (edit.op === "remove") return [];
  const out: ExtraDrop[] = [];
  const years = unstatedYears(resume, edit.after);
  if (years.length > 0) out.push({ reason: "neverInventNumber", terms: years });
  const { section, field } = edit.target;
  const missing = jdSkillsNotInResume(resume, edit.after, extraction);
  // A skills or tech-stack entry written as a list ("React" -> "React / Angular"): every alternative must be the resume's own.
  if (field === "skills" || field === "techStack") {
    const corpus = resumeCorpus(resume);
    for (const alt of termAlternatives(edit.after)) {
      if (!corpusSupportsTerm(corpus, alt) && !missing.some((m) => sameText(m, alt))) missing.push(alt.trim());
    }
  }
  if (missing.length > 0) out.push({ reason: "jdSkillNotInResume", terms: missing });
  if (field !== "skills" && field !== "techStack") {
    const source = section === "summary" || section === "personal" ? resumeCorpus(resume) : corpusOf(entryOf(resume, edit));
    const leaks = responsibilityLeaks(edit.after, edit.op === "replace" ? edit.before : "", source, extraction.responsibilities);
    if (leaks.length > 0) out.push({ reason: "jdResponsibility", terms: leaks });
  }
  const limit = section === "personal" && field === "headline" ? JD_TERM_LIMITS.headline : section === "summary" ? JD_TERM_LIMITS.summary : null;
  const used = limit !== null ? jdTermsIn(edit.after, extraction) : [];
  if ((limit !== null && used.length > limit) || (section === "summary" && jdListRun(edit.after, extraction) >= JD_LIST_RUN)) {
    out.push({ reason: "jdStuffing", terms: used });
  }
  return out;
}

/**
 * - extraCheck: the checks above
 * - allow (never-invent): every spelling of a JD term the resume already has
 *   ("RESTful" when the resume says "REST APIs"), and in a headline or summary
 *   the role title ("Aspiring Frontend Developer")
 * - sameTerm (never-drop): a term kept under another spelling counts as kept
 */
export function tailoringFilterOptions(resume: Resume, extraction: JobExtraction): FilterOptions {
  const { scorable } = jobTerms(extraction);
  const spellings = scorable.flatMap((t) => t.spellings).filter((s) => resumeHasTerm(resume, s)).flatMap((s) => termVariants(s));
  const wording = spellings.join(" \n ");
  return {
    extraCheck: (r, edit) => tailoringDropReason(r, edit, extraction),
    extraChecks: (r, edit) => tailoringDropReasons(r, edit, extraction),
    allow: (edit) =>
      edit.target.section === "personal" || edit.target.section === "summary" ? `${wording} \n ${extraction.role ?? ""}` : wording,
    sameTerm: (term, entry) => textHasTerm(entry, term),
  };
}

const REASON_MAX = 300;

/**
 * "Why it helps" for a tailoring card: starts with a capital and names what
 * the job asks for. A model reason that names no JD term (or the role) gets
 * the JD terms its new text uses in front ("The job asks for React, SQL.
 * Names …"); with none, it's only capitalised.
 */
export function jobReason(reason: string, text: string, extraction: JobExtraction): string {
  const trimmed = reason.trim();
  const own = trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
  const role = extraction.role?.trim();
  if (jdTermsIn(own, extraction).length > 0 || (role && textHasTerm(own, role))) return own;
  const terms = jdTermsIn(text, extraction).slice(0, 3);
  const lead = terms.length > 0 ? `The job asks for ${terms.join(", ")}.` : role && textHasTerm(text, role) ? `The job is ${role}.` : "";
  if (!lead) return own;
  const full = `${lead} ${own}`;
  return full.length <= REASON_MAX ? full : lead;
}

/** postFilterAnalysis with the tailoring checks: used by the tailoring route and the eval harness. */
export function postFilterTailoring(
  resume: Resume,
  suggestions: readonly AnalysisSuggestion[],
  wire: AnalysisWireDrops,
  extraction: JobExtraction,
  { collectRejected = false }: { collectRejected?: boolean } = {},
) {
  const result = postFilterAnalysis(resume, suggestions, wire, { ...tailoringFilterOptions(resume, extraction), collectRejected });
  return {
    ...result,
    suggestions: result.suggestions.map((s) =>
      s.op === "reorder" || s.op === "rename" ? s : { ...s, reason: jobReason(s.reason, s.op === "remove" ? s.before : s.after, extraction) },
    ),
  };
}
