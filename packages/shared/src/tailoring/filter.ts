import { postFilterAnalysis, type AnalysisWireDrops, type FilterOptions } from "../ai/suggestion-filter";
import type { AnalysisSuggestion, DropReason } from "../ai/analysis";
import type { TextResumeEdit } from "../edits/schema";
import type { Resume } from "../schemas/resume";
import type { JobExtraction } from "./job";
import { jobTerms } from "./match";
import { resumeHasTerm, termVariants, textHasTerm } from "./terms";

/**
 * The tailoring post-filter: every check the analysis uses (never-invent,
 * never-drop, unverified outcome, unverified praise, added item, bad rewrite,
 * duplicates, the cap), plus two of its own, run before never-invent so their
 * drops are counted under their own reason:
 * - jdSkillNotInResume: the new text names a skill or tool from the JD that
 *   the resume doesn't mention anywhere (any spelling in TERM_ALIASES). The JD
 *   may supply WORDING for what the resume already says ("REST APIs" ->
 *   "RESTful services"), never a new skill.
 * - jdStuffing: a headline with more than 3, or a summary with more than 6,
 *   distinct JD terms.
 * The job's role title may appear in a headline or summary ("Aspiring
 * Frontend Developer"); the company name may not (never-invent catches it).
 */

export const JD_TERM_LIMITS = Object.freeze({ headline: 3, summary: 6 });

/** Distinct JD terms (scorable and soft skills) that appear in `text`. */
export function jdTermsIn(text: string, extraction: JobExtraction): string[] {
  const { scorable, soft } = jobTerms(extraction);
  return [...scorable.map((t) => t.term), ...soft].filter((t) => textHasTerm(text, t));
}

/** Scorable JD terms (skills, tools, keywords) in `text` that the resume doesn't mention anywhere. */
export function jdSkillsNotInResume(resume: Resume, text: string, extraction: JobExtraction): string[] {
  return jobTerms(extraction)
    .scorable.map((t) => t.term)
    .filter((t) => textHasTerm(text, t) && !resumeHasTerm(resume, t));
}

/** The two tailoring checks for one proposal. */
export function tailoringDropReason(resume: Resume, edit: TextResumeEdit, extraction: JobExtraction): DropReason | null {
  if (edit.op === "remove") return null;
  if (jdSkillsNotInResume(resume, edit.after, extraction).length > 0) return "jdSkillNotInResume";
  const { section, field } = edit.target;
  const limit = section === "personal" && field === "headline" ? JD_TERM_LIMITS.headline : section === "summary" ? JD_TERM_LIMITS.summary : null;
  if (limit !== null && jdTermsIn(edit.after, extraction).length > limit) return "jdStuffing";
  return null;
}

/**
 * - extraCheck: the two checks above
 * - allow (never-invent): every spelling of a JD term the resume already has
 *   ("RESTful" when the resume says "REST APIs"), and in a headline or summary
 *   the role title ("Aspiring Frontend Developer")
 * - sameTerm (never-drop): a term kept under another spelling counts as kept
 */
export function tailoringFilterOptions(resume: Resume, extraction: JobExtraction): FilterOptions {
  const { scorable } = jobTerms(extraction);
  const spellings = scorable.filter((t) => resumeHasTerm(resume, t.term)).flatMap((t) => termVariants(t.term));
  const wording = spellings.join(" \n ");
  return {
    extraCheck: (r, edit) => tailoringDropReason(r, edit, extraction),
    allow: (edit) =>
      edit.target.section === "personal" || edit.target.section === "summary" ? `${wording} \n ${extraction.role ?? ""}` : wording,
    sameTerm: (term, entry) => textHasTerm(entry, term),
  };
}

/** postFilterAnalysis with the tailoring checks: used by the tailoring route and the eval harness. */
export function postFilterTailoring(resume: Resume, suggestions: readonly AnalysisSuggestion[], wire: AnalysisWireDrops, extraction: JobExtraction) {
  return postFilterAnalysis(resume, suggestions, wire, tailoringFilterOptions(resume, extraction));
}
