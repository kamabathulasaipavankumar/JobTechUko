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

/**
 * The line itself: the visible text (aria-hidden) with a trend icon, and the
 * spoken text for screen readers. The icon is glued to the first word (one
 * nowrap run inside normal text), so it never sits alone on a line when the
 * text wraps at 375px.
 */
export function MatchDelta({ before, after }: { before: number | null; after: number | null }) {
  const { shown, spoken } = matchDeltaText(before, after);
  const diff = before !== null && after !== null ? after - before : 0;
  const Icon = diff > 0 ? TrendingUpIcon : diff < 0 ? TrendingDownIcon : null;
  const space = shown.indexOf(" ");
  const first = space < 0 ? shown : shown.slice(0, space);
  const rest = space < 0 ? "" : shown.slice(space);
  return (
    <span>
      <span aria-hidden className="tabular-nums">
        {Icon ? (
          <span className="whitespace-nowrap" data-match-trend="">
            <Icon className="mr-1.5 inline size-4 shrink-0 align-[-0.2em]" />
            {first}
          </span>
        ) : (
          first
        )}
        {rest}
      </span>
      <span className="sr-only">{spoken}</span>
    </span>
  );
}
