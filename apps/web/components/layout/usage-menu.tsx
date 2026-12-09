"use client";

import {
  AI_FEATURE_LABEL,
  MONTHLY_FEATURES,
  formatResetDate,
  type UsageSummary,
} from "@jobtechuko/shared";
import { ProgressRing } from "@/components/dashboard/progress-ring";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverDescription, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/** The AI features that work today and count toward the header pill. */
const PILL_FEATURES = ["analysis", "import"] as const;

/** What's left this month of the features that work today (analyses + imports). */
export function aiUsesLeft(usage: UsageSummary): { left: number; total: number; percent: number } {
  let left = 0;
  let total = 0;
  for (const feature of PILL_FEATURES) {
    const { used, limit } = usage.monthly[feature];
    total += limit;
    left += Math.max(0, limit - used);
  }
  return { left, total, percent: total > 0 ? Math.round((left / total) * 100) : 0 };
}

/**
 * Header usage pill ("AI uses: 63% left (5/8)": analyses + imports this
 * month), opening the full breakdown: what's left of the plan's AI allowance
 * this month (tailorings, analyses, cover letters, imports) and today (chat).
 * Numbers come from get_my_usage(); this component only renders them.
 */
export function UsageMenu({ usage }: { usage: UsageSummary | null }) {
  const pill = usage ? aiUsesLeft(usage) : null;
  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            variant="outline"
            className="min-w-11 gap-2 rounded-full bg-card px-3 shadow-xs"
            aria-label={pill ? `AI uses: ${pill.left} of ${pill.total} left this month` : "AI usage"}
            data-tour="usage"
          />
        }
      >
        <ProgressRing value={pill?.percent ?? 0} size={18} stroke={3} band="good" />
        {pill ? (
          <>
            <span aria-hidden className="hidden font-normal sm:inline">
              AI uses: <span className="font-semibold">{pill.percent}% left</span>{" "}
              <span className="text-muted-foreground tabular-nums">
                ({pill.left}/{pill.total})
              </span>
            </span>
            <span aria-hidden className="font-semibold tabular-nums sm:hidden">
              {pill.left}/{pill.total}
            </span>
          </>
        ) : (
          <span aria-hidden className="hidden sm:inline">
            AI usage
          </span>
        )}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(20rem,calc(100vw-2rem))] gap-3 p-4">
        <div className="flex flex-col gap-0.5">
          <PopoverTitle className="font-heading text-base font-semibold">
            {usage ? `${usage.planName} plan` : "AI usage"}
          </PopoverTitle>
          <PopoverDescription className="text-xs">
            {usage
              ? `Monthly limits reset on ${formatResetDate(usage.nextMonthlyReset)}. Chat resets at midnight (India time).`
              : "We couldn't load your usage right now. Please refresh the page."}
          </PopoverDescription>
        </div>

        {usage ? (
          <ul className="flex flex-col gap-3">
            {MONTHLY_FEATURES.map((feature) => (
              <UsageRow
                key={feature}
                label={AI_FEATURE_LABEL[feature]}
                used={usage.monthly[feature].used}
                limit={usage.monthly[feature].limit}
                period="this month"
              />
            ))}
            <UsageRow label={AI_FEATURE_LABEL.chat} used={usage.chat.used} limit={usage.chat.limit} period="today" />
          </ul>
        ) : null}

        {usage && usage.credits > 0 ? (
          <p className="rounded-md bg-highlight px-3 py-2 text-xs font-medium text-highlight-foreground">
            Top-up credits: {usage.credits}. Used after a monthly limit runs out (not for chat).
          </p>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}

function UsageRow({ label, used, limit, period }: { label: string; used: number; limit: number; period: string }) {
  const shown = Math.min(used, limit);
  const usedUp = limit > 0 && used >= limit;
  const percent = limit > 0 ? Math.round((shown / limit) * 100) : 100;
  return (
    <li className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="font-medium">{label}</span>
        <span className="tabular-nums text-muted-foreground">
          {shown}/{limit} {period}
          {usedUp ? <span className="ml-1.5 font-semibold text-foreground">· Used up</span> : null}
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
        <div
          className={cn("h-full rounded-full", usedUp ? "bg-muted-foreground" : "bg-primary")}
          style={{ width: `${percent}%` }}
        />
      </div>
    </li>
  );
}
