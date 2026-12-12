import type { StoredSuggestion } from "../ai/analysis";
import type { Resume } from "../schemas/resume";
import type { JobExtraction } from "./job";
import { TERM_WEIGHTS, jobTerms, textHasJobTerm, type JobTerm } from "./match";
import { wordStem } from "./terms";

/**
 * Reorder proposals for a job, computed in code (never by a model): they
 * can't invent, drop or reword anything, cost no AI call and are the same
 * every time. Each is a `reorder` edit the student accepts or declines like
 * any other card:
 * - skills: ONE card for every group, the skills this job asks for first
 *   inside each group. Skill categories never move.
 * - projects: the project that uses most of this job's terms first, only
 *   when it's clearly more relevant than the current first.
 * - bullets inside an internship / job / project: the most relevant bullet
 *   moves to the top (the others keep their order), only when it's clearly
 *   more relevant than the current first.
 * At most MAX_REORDERS cards, the biggest gains first. Experience entries keep
 * their order (recruiters expect newest first). Relevance is the sum of the
 * weights (must-have 3, keyword 2, nice-to-have 1) of the job's terms in the
 * text, with the longest name matched first ("React" isn't counted inside
 * "React Testing Library"). The page lists rewrites before reorders.
 */

export const MAX_REORDERS = 3;
/** "Clearly more relevant": at least one more keyword's weight than the current first. */
export const CLEAR_GAIN = TERM_WEIGHTS.keyword;

type Weighted = JobTerm & { weight: number };

/** Sum of the weights of the job's scorable terms found in `text`. */
export function relevance(text: string, terms: readonly Weighted[]): number {
  return terms.reduce((sum, t) => (textHasJobTerm(text, t) ? sum + t.weight : sum), 0);
}

/** Stable order by descending score; null when nothing moves. */
function reordered<T>(items: readonly T[], score: (item: T) => number): T[] | null {
  if (items.length < 2) return null;
  const ranked = items.map((item, i) => ({ item, i, s: score(item) })).sort((a, b) => b.s - a.s || a.i - b.i);
  return ranked.every((r, i) => r.i === i) ? null : ranked.map((r) => r.item);
}

/** The best item moved to the top (the rest keep their order), when it beats the current first by CLEAR_GAIN. */
function bestFirst<T>(items: readonly T[], score: (item: T) => number): { order: T[]; gain: number } | null {
  if (items.length < 2) return null;
  const scores = items.map(score);
  let best = 0;
  scores.forEach((s, i) => {
    if (s > scores[best]!) best = i;
  });
  const gain = scores[best]! - scores[0]!;
  if (best === 0 || gain < CLEAR_GAIN) return null;
  return { order: [items[best]!, ...items.filter((_, i) => i !== best)], gain };
}

/** "A", "A and B", "A, B and C" */
const list = (names: readonly string[]) =>
  names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;

/** Nouns for what a bullet did, by the stem of a word in it ("Migrated", "migration" -> "migration"). */
const TOPIC_BY_STEM: Readonly<Record<string, string>> = Object.freeze({
  migrat: "migration", integrat: "integration", optimiz: "optimization", optimis: "optimization", test: "testing",
  automat: "automation", deploy: "deployment", access: "accessibility work", redesign: "redesign", dashboard: "dashboard",
  refactor: "refactoring", document: "documentation", analys: "analysis", design: "design", api: "API work",
});

/** "your TypeScript migration", "your Jest testing", "your React work": short, never the entry's name. */
function topic(text: string, term: string): string {
  for (const word of text.toLowerCase().match(/[a-z]+/g) ?? []) {
    const noun = TOPIC_BY_STEM[wordStem(word)];
    if (noun) return `your ${term} ${noun}`;
  }
  return `your ${term} work`;
}

const SHORT_NAME = 30;

export function tailoringReorders(resume: Resume, extraction: JobExtraction): StoredSuggestion[] {
  const terms: Weighted[] = jobTerms(extraction).scorable.map((t) => ({ ...t, weight: TERM_WEIGHTS[t.group] }));
  if (terms.length === 0) return [];
  /** The job's terms in `text`, heaviest first. */
  const named = (text: string) => terms.filter((t) => textHasJobTerm(text, t)).sort((a, b) => b.weight - a.weight).map((t) => t.term);
  const cards: Array<{ s: Omit<StoredSuggestion, "id">; gain: number }> = [];

  // Projects: the most relevant first, when it clearly beats the current first.
  const projectText = (p: Resume["projects"][number]) => [p.name, p.description ?? "", ...p.bullets, ...p.techStack].join(" \n ");
  const projects = bestFirst(resume.projects, (p) => relevance(projectText(p), terms));
  if (projects) {
    const first = projects.order[0]!;
    const name = first.name.length <= SHORT_NAME ? first.name : "your most relevant project";
    cards.push({
      gain: projects.gain,
      s: {
        op: "reorder",
        target: { section: "projects", field: "items" },
        before: resume.projects.map((p) => p.id),
        after: projects.order.map((p) => p.id),
        reason: `Puts ${name} first: it uses ${list(named(projectText(first)).slice(0, 3))}, which this job asks for.`,
        priority: "medium",
      },
    });
  }

  // Bullets: the most relevant one to the top of its entry.
  for (const section of ["experience", "projects"] as const) {
    for (const item of resume[section]) {
      if (item.bullets.some((b) => !b.trim())) continue; // a blank line isn't a valid reorder element
      const moved = bestFirst(item.bullets, (b) => relevance(b, terms));
      if (!moved) continue;
      const lead = moved.order[0]!;
      const fresh = named(lead).filter((t) => !named(item.bullets[0]!).includes(t));
      const asked = fresh.length > 0 ? fresh : named(lead);
      cards.push({
        gain: moved.gain,
        s: {
          op: "reorder",
          target: { section, itemId: item.id, field: "bullets" },
          before: [...item.bullets],
          after: moved.order,
          reason: `Puts ${topic(lead, asked[0]!)} first: this job asks for ${list(asked.slice(0, 2))}.`,
          priority: "low",
        },
      });
    }
  }

  // Skills: one card for every group, never moving a category.
  const groups = resume.skills.map((g) => reordered(g.skills, (s) => relevance(s, terms)) ?? g.skills);
  const flatBefore = resume.skills.flatMap((g) => g.skills);
  const flatAfter = groups.flat();
  if (flatBefore.length <= 400 && flatAfter.some((s, i) => s !== flatBefore[i])) {
    const firsts = resume.skills.flatMap((g, i) => {
      const order = groups[i]!;
      const movedUp = order.filter((s, j) => relevance(s, terms) > 0 && g.skills.indexOf(s) > j);
      return movedUp;
    });
    cards.push({
      gain: CLEAR_GAIN,
      s: {
        op: "reorder",
        target: { section: "skills", field: "skills" },
        before: flatBefore,
        after: flatAfter,
        reason: `Lists the skills this job asks for first in each group: ${firsts.length > 3 ? `${firsts.slice(0, 3).join(", ")} and more` : list(firsts)}.`,
        priority: "low",
      },
    });
  }

  // The biggest gains first, at most MAX_REORDERS (stable: projects, bullets, skills on a tie).
  return cards
    .map((c, i) => ({ ...c, i }))
    .sort((a, b) => b.gain - a.gain || a.i - b.i)
    .slice(0, MAX_REORDERS)
    .map((c, i) => ({ ...c.s, id: `r${i + 1}` }) as StoredSuggestion);
}
