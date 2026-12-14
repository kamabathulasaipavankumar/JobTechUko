import type { StoredSuggestion } from "../ai/analysis";
import { corpusSupportsTerm, resumeCorpus } from "../edits/never-invent";
import { isAlternativesList, isSameSkillSpelling } from "../edits/rename";
import { sameText } from "../edits/same-text";
import type { Resume } from "../schemas/resume";
import type { JobExtraction } from "./job";
import { jobTerms } from "./match";
import { termAlternatives } from "./terms";

/**
 * "Use the job's wording" (computed in code, never by a model): ONE Skills
 * card that renames every skill the resume spells differently from the job
 * when both are the same skill ("HTML" -> "HTML5", "ReactJS" -> "React",
 * "Node" -> "Node.js"). The match already counts them as met; an ATS that
 * looks for the job's exact words may not. Never a different skill (Java is
 * not JavaScript, SQL is not MySQL) or a bigger claim ("Excel" never becomes
 * "Advanced Excel"): isSameSkillSpelling. Skills list entries only, and only
 * a whole entry ("HTML/CSS" is left alone). A JD term with alternatives
 * ("React / Angular") gives only the one alternative that is the same skill:
 * the new name is never a list, and never-invent must pass on it.
 */

const list = (names: readonly string[]) =>
  names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;

/** "react" from a JD that writes in lowercase would make "ReactJS" look worse: keep the resume's case then. */
const worseCase = (from: string, to: string) => to === to.toLowerCase() && from !== from.toLowerCase();

export function tailoringWording(resume: Resume, extraction: JobExtraction): StoredSuggestion[] {
  const skills = resume.skills.flatMap((g) => g.skills);
  const corpus = resumeCorpus(resume);
  const before: string[] = [];
  const after: string[] = [];
  for (const term of jobTerms(extraction).scorable) {
    // Each alternative on its own: "React / Angular" renames "ReactJS" to "React", never to the whole list.
    for (const alt of termAlternatives(term.term)) {
      // Never-invent, as for every proposal: the new name must be a skill the resume already states (in any spelling).
      if (isAlternativesList(alt) || !corpusSupportsTerm(corpus, alt)) continue;
      if (skills.some((s) => sameText(s, alt)) || after.some((a) => sameText(a, alt))) continue;
      const from = skills.find((s) => !before.includes(s) && isSameSkillSpelling(s, alt) && !worseCase(s, alt));
      if (!from) continue;
      before.push(from);
      after.push(alt.trim());
    }
  }
  if (before.length === 0 || before.length > 50) return [];
  const pairs = before.map((b, i) => `${b} → ${after[i]}`);
  return [
    {
      id: "w1",
      op: "rename",
      target: { section: "skills", field: "skills" },
      before,
      after,
      reason: `Same skills, written the way this job writes them: ${list(pairs)}. Some ATS look for the exact words.`,
      priority: "low",
    },
  ];
}
