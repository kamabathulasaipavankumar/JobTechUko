import { z } from "zod";

/**
 * AI features and quotas (docs/requirements.md §3). Counts and limits come from
 * the database (`plans`, `ai_usage`, `get_my_usage()`); this module holds the
 * names, labels and India-time period helpers the web and mobile apps share.
 */

/** `job_match` (Step 2.5): the Tailor page's Match step; no monthly quota, an hourly limit (`plans.hourly_job_matches`). */
export const AI_FEATURES = ["tailoring", "analysis", "cover_letter", "import", "chat", "health_check", "job_match"] as const;
export type AiFeature = (typeof AI_FEATURES)[number];

/** Features with a monthly quota (top-up credits apply after it's used up). */
export const MONTHLY_FEATURES = ["tailoring", "analysis", "cover_letter", "import"] as const;
export type MonthlyFeature = (typeof MONTHLY_FEATURES)[number];

export const AI_FEATURE_LABEL: Record<AiFeature, string> = {
  tailoring: "Tailorings",
  analysis: "AI analyses",
  // Application emails ("Draft with AI") spend this quota.
  cover_letter: "AI drafts",
  import: "Imports",
  chat: "Chat messages",
  health_check: "Health checks",
  job_match: "Job matches",
};

const Count = z.object({ used: z.number().int().min(0), limit: z.number().int().min(0) });

/** Output of the `get_my_usage()` database function. */
export const UsageSummarySchema = z.object({
  planId: z.string(),
  planName: z.string(),
  credits: z.number().int().min(0),
  periodMonth: z.iso.date(),
  nextMonthlyReset: z.iso.date(),
  monthly: z.object({
    tailoring: Count,
    analysis: Count,
    cover_letter: Count,
    import: Count,
  }),
  chat: Count,
});
export type UsageSummary = z.infer<typeof UsageSummarySchema>;

/** Why a reservation was refused (reserve_usage `reason`). */
export const QUOTA_REASONS = [
  "no_profile",
  "consent_required",
  "quota_exhausted",
  "daily_limit",
  /** `job_match`: more than the plan's hourly_job_matches in the last hour. */
  "hourly_limit",
  "user_daily_cap",
  "global_cap",
  /** A call for the same resource (e.g. one tailored copy's application email) is still running. */
  "in_progress",
] as const;
export type QuotaReason = (typeof QUOTA_REASONS)[number];

export const IST_TIME_ZONE = "Asia/Kolkata";

const istDate = new Intl.DateTimeFormat("en-CA", { timeZone: IST_TIME_ZONE });

/** India-time calendar day, "YYYY-MM-DD" (matches SQL `ist_day`). */
export function istDay(date: Date): string {
  return istDate.format(date);
}

/** First day of the India-time month, "YYYY-MM-01" (matches SQL `ist_month_start`). */
export function istMonthStart(date: Date): string {
  return `${istDay(date).slice(0, 7)}-01`;
}

/** First day of the next India-time month, "YYYY-MM-01": when monthly quotas reset. */
export function nextMonthlyReset(date: Date): string {
  const [y, m] = istDay(date).split("-").map(Number) as [number, number];
  const next = m === 12 ? { y: y + 1, m: 1 } : { y, m: m + 1 };
  return `${next.y}-${String(next.m).padStart(2, "0")}-01`;
}

/** "1 Jan" for a "YYYY-MM-DD" date, for the reset note. */
export function formatResetDate(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number) as [number, number, number];
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }).format(
    new Date(Date.UTC(y, m - 1, d)),
  );
}
