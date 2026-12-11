import { editorHref } from "@/lib/editor-href";
import type { StrengthHintTarget } from "@jobtechuko/shared";
import type { DashboardItem } from "./types";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const INSIGHTS_SHOWN = 5;

/** Where a hint or tile sends the student in the editor. */
export function hintHref(id: string, target: StrengthHintTarget) {
  return target === "analysis" ? editorHref(id, { view: "analysis" }) : editorHref(id, { section: target });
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
  const groups = new Map<string, { first: DashboardItem; target: StrengthHintTarget; titles: string[] }>();
  for (const item of items) {
    for (const h of item.card?.hints ?? []) {
      const group = groups.get(h.text);
      if (group) group.titles.push(item.title);
      else groups.set(h.text, { first: item, target: h.target, titles: [item.title] });
    }
  }
  const hints = [...groups].map(([text, g]) => ({
    key: `${g.first.id}:${text}`,
    text,
    // No "+N pts": those are strength points, and the dashboard shows only the ATS score.
    where: g.titles.length > 1 ? plural(g.titles.length, "resume") : g.titles[0]!,
    href: hintHref(g.first.id, g.target),
    placeholder: false,
  }));
  return [...placeholders, ...hints].slice(0, INSIGHTS_SHOWN);
}

