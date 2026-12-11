import type { StrengthHintTarget } from "@jobtechuko/shared";
import type { DashboardItem } from "./types";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const INSIGHTS_SHOWN = 5;

/** Where a hint or tile sends the student in the editor. */
export function hintHref(id: string, target: StrengthHintTarget) {
  if (target === "analysis") return `/resume/${id}?view=analysis`;
  return target === "personal" ? `/resume/${id}` : `/resume/${id}?section=${target}`;
}

type Insight = { key: string; text: string; where: string; href: string; placeholder: boolean };

/**
 * One row per fix: the same hint on several resumes is grouped ("2 resumes"),
 * linking to the first (most recently changed) of them.
 */
export function dashboardInsights(items: DashboardItem[]): Insight[] {
  const placeholders = items.flatMap((item) =>
    item.card && item.card.placeholders > 0
      ? [{
          key: `${item.id}:placeholders`,
          text: `Fill ${plural(item.card.placeholders, "placeholder")}`,
          where: item.title,
          href: `/resume/${item.id}?fill=1`,
          placeholder: true,
        }]
      : [],
  );
  const groups = new Map<string, { first: DashboardItem; target: StrengthHintTarget; titles: string[]; points: number }>();
  for (const item of items) {
    for (const h of item.card?.hints ?? []) {
      const group = groups.get(h.text);
      if (group) {
        group.titles.push(item.title);
        group.points = Math.max(group.points, h.points);
      } else {
        groups.set(h.text, { first: item, target: h.target, titles: [item.title], points: h.points });
      }
    }
  }
  const hints = [...groups].map(([text, g]) => ({
    key: `${g.first.id}:${text}`,
    text,
    where: `${g.titles.length > 1 ? plural(g.titles.length, "resume") : g.titles[0]} · ${g.titles.length > 1 ? "up to " : ""}+${g.points} pts`,
    href: hintHref(g.first.id, g.target),
    placeholder: false,
  }));
  return [...placeholders, ...hints].slice(0, INSIGHTS_SHOWN);
}

