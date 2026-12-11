import { TrendingDownIcon, TrendingUpIcon } from "lucide-react";

/**
 * The match before and after tailoring, as words. `shown` is what's on screen
 * ("58 → 63 (up 5)"), `spoken` what a screen reader reads ("58 to 63, up 5"):
 * the arrow is never read, and numbers never run together.
 */
export function matchDeltaText(before: number | null, after: number | null): { shown: string; spoken: string } {
  if (before === null || after === null) {
    const text = "Not enough technical terms to score this job.";
    return { shown: text, spoken: text };
  }
  const diff = after - before;
  if (diff === 0) {
    return { shown: `Match with this job: ${before} (no change yet)`, spoken: `Match with this job: ${before}, no change yet` };
  }
  const change = diff > 0 ? `up ${diff}` : `down ${-diff}`;
  return { shown: `Match with this job: ${before} → ${after} (${change})`, spoken: `Match with this job: ${before} to ${after}, ${change}` };
}

/** The line itself: the visible text (aria-hidden) with a trend icon, and the spoken text for screen readers. */
export function MatchDelta({ before, after }: { before: number | null; after: number | null }) {
  const { shown, spoken } = matchDeltaText(before, after);
  const diff = before !== null && after !== null ? after - before : 0;
  const Icon = diff > 0 ? TrendingUpIcon : diff < 0 ? TrendingDownIcon : null;
  return (
    <span>
      <span aria-hidden className="inline-flex flex-wrap items-center gap-x-1.5 tabular-nums">
        {Icon ? <Icon className="size-4 shrink-0" /> : null}
        {shown}
      </span>
      <span className="sr-only">{spoken}</span>
    </span>
  );
}
