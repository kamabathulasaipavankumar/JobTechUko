import type { Resume } from "../schemas/resume";
import { textHasTerm } from "../tailoring/terms";
import { applyResumeEdits } from "./apply";
import { CONCEPT_TERMS, FACT_TERMS } from "./lexicon";
import {
  ACRONYM,
  NUMBER,
  TECH_SHAPE,
  corpusHas,
  corpusNumbers,
  corpusOf,
  isSentenceStart,
} from "./never-invent";
import { PLACEHOLDER } from "./placeholders";
import type { TextEditCore, TextResumeEdit } from "./schema";

/**
 * Code-level "never drop" check for AI change proposals, the mirror of
 * never-invent. A rewrite may improve the wording AROUND the student's facts,
 * but it must not quietly remove them. It is rejected when a term in its
 * `before` text is missing afterwards:
 * - a number (metrics, counts, years)
 * - a skill or technology: FACT_TERMS, CONCEPT_TERMS (e.g. "component
 *   architecture", "reusable"), and the resume's own skills and tech stacks
 * - an organization from the resume (employer, institution, issuer)
 * - a proper-noun, acronym or tech-shaped token (Material UI, HTML5/CSS3, Node.js)
 * So "JavaScript, Tailwind CSS and Bootstrap" → "modern UI frameworks" is
 * rejected, while moving "React" into a sentence that still names it passes.
 * A rewrite (`replace`) must keep every term in its OWN new text: a term
 * still in the project's tech stack or another bullet doesn't excuse dropping
 * it from this one ("React, Fabric and Three.js" → "React" was let through that
 * way). Another spelling of the same term counts (TERM_ALIASES: "ReactJS" →
 * "React"). A `remove` loses its text, so its terms must still be somewhere
 * in the same entry (the item, the Basics or the summary).
 */

export type NeverDropResult = { ok: true } | { ok: false; dropped: string[] };

/** The resume's own vocabulary that must not disappear: skills, tech stacks, organizations. */
export function resumeTerms(resume: Resume): string[] {
  const terms = [
    ...resume.skills.flatMap((group) => group.skills),
    ...resume.projects.flatMap((project) => project.techStack),
    ...resume.experience.map((item) => item.organization),
    ...resume.projects.map((item) => item.organization ?? ""),
    ...resume.education.flatMap((item) => [item.institution, item.boardOrUniversity ?? ""]),
    ...resume.certifications.map((item) => item.issuer ?? ""),
    ...[...resume.achievements, ...resume.positionsOfResponsibility, ...resume.extracurriculars].map(
      (item) => item.organization ?? "",
    ),
  ];
  return terms.map((t) => t.trim().toLowerCase()).filter((t) => t.length > 1);
}

/** Proper-noun / acronym / tech-shaped tokens in `text` ("HTML5/CSS3" gives "html5" and "css3"). */
function nameTokens(text: string): string[] {
  const out: string[] = [];
  const words = text.split(/\s+/).filter(Boolean);
  words.forEach((raw, i) => {
    const word = raw.replace(/^[("'“‘]+|[)"'”’,.!?:;]+$/g, "");
    if (!word || /^\d/.test(word)) return;
    const named =
      TECH_SHAPE.test(word) || ACRONYM.test(word) || (/^[A-Z]/.test(word) && !isSentenceStart(words, i) && word !== "I");
    if (!named) return;
    for (const part of word.split("/")) {
      const clean = part.replace(/[,.;:]+$/, "").toLowerCase();
      if (clean.length > 1) out.push(clean);
    }
  });
  return out;
}

/** Everything in `before` that must survive somewhere in the entry. */
export function protectedTerms(before: string, resume: Resume): { numbers: string[]; terms: string[] } {
  const clean = before.replace(PLACEHOLDER, " ");
  const lower = ` ${clean.toLowerCase()} `;
  const numbers = [...new Set((clean.match(NUMBER) ?? []).map((n) => n.replace(/,/g, "")))];
  const vocabulary = [...FACT_TERMS, ...CONCEPT_TERMS, ...resumeTerms(resume)];
  const terms = new Set<string>(vocabulary.filter((term) => corpusHas(lower, term)));
  for (const token of nameTokens(clean)) terms.add(token);
  return { numbers, terms: [...terms] };
}

/** The entry an edit belongs to, in `resume`: the item, the Basics, or the summary. */
export function entryOf(resume: Resume, edit: TextEditCore): unknown {
  const { section, itemId } = edit.target;
  if (section === "personal") return resume.personal;
  if (section === "summary") return resume.summary ?? "";
  const items = resume[section] as ReadonlyArray<{ id: string }>;
  return items.find((item) => item.id === itemId) ?? "";
}

/**
 * Checks one proposal: every protected term of its `before` text is in its
 * new text (a replace) or still in the entry (a remove). Another spelling of
 * the same term counts ("REST" kept as "RESTful services", TERM_ALIASES);
 * `sameTerm` may widen that further.
 */
export function checkNeverDrop(
  resume: Resume,
  edit: TextEditCore & { id?: string },
  { sameTerm }: { sameTerm?: (term: string, entry: string) => boolean } = {},
): NeverDropResult {
  if (edit.op === "add" || !edit.before) return { ok: true };
  const applied = applyResumeEdits(resume, [{ ...edit, id: edit.id ?? "check" } as TextResumeEdit]);
  // A proposal that can't be applied is rejected by the target checks, not here.
  if (!applied.ok) return { ok: true };

  const kept = (edit.op === "replace" ? edit.after : corpusOf(entryOf(applied.resume, edit))).replace(PLACEHOLDER, " ");
  const corpus = corpusOf(kept);
  const { numbers, terms } = protectedTerms(edit.before, resume);
  const known = corpusNumbers(corpus);
  const dropped = [
    ...numbers.filter((n) => !known.has(n)),
    ...terms.filter((term) => !corpusHas(corpus, term) && !textHasTerm(kept, term) && !sameTerm?.(term, kept)),
  ];
  return dropped.length > 0 ? { ok: false, dropped } : { ok: true };
}
