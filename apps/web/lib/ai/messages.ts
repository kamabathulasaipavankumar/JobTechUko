import { formatResetDate, type QuotaReason } from "@jobtechuko/shared";

/**
 * User-facing messages for AI failures. Pure (no server-only imports) so it's
 * unit-tested and shared by Server Actions and Route Handlers. Errors are
 * matched by shape (`code` from AiError, `reason` from QuotaError).
 */

type AiErrorLike = { name?: string; code?: unknown; reason?: unknown; attempts?: unknown };

const QUOTA_MESSAGE: Record<QuotaReason, string> = {
  no_profile: "We couldn't find your account. Please log in again.",
  consent_required: "Please accept the Privacy Policy and Terms to use AI features.",
  quota_exhausted: "You've used this month's free allowance for this feature.",
  daily_limit: "You've reached today's chat limit. It resets at midnight (India time).",
  hourly_limit: "You've matched a lot of jobs in the last hour. Please try again in a little while.",
  user_daily_cap: "You've reached today's AI limit. It resets at midnight (India time).",
  global_cap: "AI is very busy today. Please try again tomorrow.",
  // Only the application email reserves per resource today (409 from its route).
  in_progress: "An email for this resume is already being drafted. Wait for it to finish, then try again.",
};

const AI_MESSAGE: Record<string, string> = {
  disabled: "AI features are switched off right now. Please try again later.",
  misconfigured: "AI features aren't available right now. Please try again later.",
  provider_unavailable: "The AI service didn't respond. Nothing was used from your allowance. Please try again.",
  rate_limited: "The AI is busy right now. Nothing was used from your allowance. Please try again in a minute.",
  timeout: "The AI took too long to answer. Nothing was used from your allowance. Please try again.",
  invalid_output: "The AI returned something we couldn't use. Nothing was used from your allowance. Please try again.",
  save_failed: "We couldn’t save the AI result. Nothing was used from your allowance. Please try again.",
  save_rejected: "We couldn’t save the AI result. Please check the document and try again.",
  cancelled: "Cancelled. Nothing was used from your monthly allowance.",
};

export function aiErrorMessage(error: unknown, nextMonthlyReset?: string): string {
  const e = (error ?? {}) as AiErrorLike;
  if (e.name === "QuotaError" && typeof e.reason === "string" && e.reason in QUOTA_MESSAGE) {
    const base = QUOTA_MESSAGE[e.reason as QuotaReason];
    return e.reason === "quota_exhausted" && nextMonthlyReset
      ? `${base} It resets on ${formatResetDate(nextMonthlyReset)}.`
      : base;
  }
  if (e.name === "AiError" && typeof e.code === "string" && e.code in AI_MESSAGE) {
    return AI_MESSAGE[e.code]!;
  }
  return "Something went wrong. Please try again.";
}

/** Short code for logs (never message text that could echo user content). */
export function aiErrorCode(error: unknown): string {
  const e = (error ?? {}) as AiErrorLike;
  if (e.name === "QuotaError" && typeof e.reason === "string") return `quota:${e.reason}`;
  if (e.name === "AiError" && typeof e.code === "string") return `ai:${e.code}`;
  // Our own ledger errors carry only a function name and a Postgres code: safe to log.
  if (error instanceof Error && /^(reserve|complete|refund)_usage failed: [\w-]+$/.test(error.message)) {
    return `ledger:${error.message}`;
  }
  // Server misconfiguration from lib/env.server.ts (the message names the variable, never its value).
  if (error instanceof Error && /^SUPABASE_SECRET_KEY (is not set|must be a secret key)/.test(error.message)) {
    return "config:SUPABASE_SECRET_KEY";
  }
  // Anything else: the error type only (messages could echo user content).
  return error instanceof Error ? `unknown:${error.name}` : "unknown";
}

/**
 * What each model attempt ran into, for logs: "model: http 429 | model: schema
 * suggestions.4.before invalid_type". AiError builds these from statuses,
 * provider error codes and schema paths only; anything else is ignored.
 */
export function aiErrorAttempts(error: unknown): string {
  const e = (error ?? {}) as AiErrorLike;
  if (e.name !== "AiError" || !Array.isArray(e.attempts)) return "";
  return e.attempts
    .filter((a): a is string => typeof a === "string")
    .map((a) => a.slice(0, 200))
    .join(" | ");
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** "id1, id2" -> set of valid UUIDs (anything else is ignored). */
export function parseIdList(value: string | undefined): ReadonlySet<string> {
  return new Set(
    (value ?? "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter((s) => UUID.test(s)),
  );
}
