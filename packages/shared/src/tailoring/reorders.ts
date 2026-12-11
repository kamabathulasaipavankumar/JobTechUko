import type { StoredSuggestion } from "../ai/analysis";
import type { Resume } from "../schemas/resume";
import type { JobExtraction } from "./job";
import { TERM_WEIGHTS, jobTerms } from "./match";
import { textHasTerm } from "./terms";

/**
 * Reorder proposals for a job, computed in code (never by a model): they
 * can't invent, drop or reword anything, cost no AI call and are the same
 * every time. Each is a `reorder` edit the student accepts or declines like
 * any other card:
 * - each skills group: the skills this job asks for first
 * - skills groups: the group with the most matching skills first
 * - projects: the project that uses most of this job's terms first
 * - bullets inside each internship / job / project: the most relevant first
 * Experience entries keep their order (recruiters expect newest first).
 * Ties keep their current order (stable), so only real differences move.
 */

type Weighted = { term: string; weight: number };

/** Sum of the weights of the job's scorable terms found in `text`. */
export function relevance(text: string, terms: readonly Weighted[]): number {
  return terms.reduce((sum, t) => (textHasTerm(text, t.term) ? sum + t.weight : sum), 0);
}

/** Stable order by descending score; null when nothing moves. */
function reordered<T>(items: readonly T[], score: (item: T) => number): T[] | null {
  if (items.length < 2) return null;
  const ranked = items.map((item, i) => ({ item, i, s: score(item) })).sort((a, b) => b.s - a.s || a.i - b.i);
  return ranked.every((r, i) => r.i === i) ? null : ranked.map((r) => r.item);
}

const names = (list: readonly string[]) => (list.length <= 3 ? list.join(", ") : `${list.slice(0, 3).join(", ")} and ${list.length - 3} more`);

export function tailoringReorders(resume: Resume, extraction: JobExtraction): StoredSuggestion[] {
  const terms: Weighted[] = jobTerms(extraction).scorable.map((t) => ({ term: t.term, weight: TERM_WEIGHTS[t.group] }));
  if (terms.length === 0) return [];
  /** The job's terms found in `text`, for the reason ("React, SQL"). */
  const named = (text: string) => names(terms.filter((t) => textHasTerm(text, t.term)).map((t) => t.term));
  const out: StoredSuggestion[] = [];
  const id = () => `r${out.length + 1}`;

  for (const group of resume.skills) {
    const order = reordered(group.skills, (s) => relevance(s, terms));
    if (!order) continue;
    const matching = order.filter((s) => relevance(s, terms) > 0);
    out.push({
      id: id(),
      op: "reorder",
      target: { section: "skills", itemId: group.id, field: "skills" },
      before: [...group.skills],
      after: order,
      reason: `Lists the ${group.category} skills this job asks for first: ${names(matching)}.`,
      priority: "medium",
    });
  }

  const groupOrder = reordered(resume.skills, (g) => g.skills.reduce((sum, s) => sum + relevance(s, terms), 0));
  if (groupOrder) {
    out.push({
      id: id(),
      op: "reorder",
      target: { section: "skills", field: "items" },
      before: resume.skills.map((g) => g.id),
      after: groupOrder.map((g) => g.id),
      reason: `Moves "${groupOrder[0]!.category}" up: it has the most skills this job asks for (${named(groupOrder[0]!.skills.join(" \n "))}).`,
      priority: "low",
    });
  }

  const projectText = (p: Resume["projects"][number]) => [p.name, p.description ?? "", ...p.bullets, ...p.techStack].join(" \n ");
  const projectOrder = reordered(resume.projects, (p) => relevance(projectText(p), terms));
  if (projectOrder) {
    out.push({
      id: id(),
      op: "reorder",
      target: { section: "projects", field: "items" },
      before: resume.projects.map((p) => p.id),
      after: projectOrder.map((p) => p.id),
      reason: `Puts "${projectOrder[0]!.name}" first: it uses more of what this job asks for (${named(projectText(projectOrder[0]!))}).`,
      priority: "high",
    });
  }

  for (const section of ["experience", "projects"] as const) {
    for (const item of resume[section]) {
      if (item.bullets.some((b) => !b.trim())) continue; // a blank line isn't a valid reorder element
      const order = reordered(item.bullets, (b) => relevance(b, terms));
      if (!order) continue;
      const label = "name" in item ? item.name : `${item.role} at ${item.organization}`;
      out.push({
        id: id(),
        op: "reorder",
        target: { section, itemId: item.id, field: "bullets" },
        before: [...item.bullets],
        after: order,
        reason: `Leads ${label} with the point that matches this job best (${named(order[0]!)}).`,
        priority: "low",
      });
    }
  }
  return out;
}
