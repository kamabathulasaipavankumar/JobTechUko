import type { QuotaReason } from "@jobtechuko/shared";

/**
 * Why an AI call didn't produce a result. Codes are stored in ai_usage.error
 * (never prompt text) and mapped to friendly messages by the app.
 * - disabled:             AI_ENABLED is off (no usage row is written)
 * - misconfigured:        AI is on but a key or model is missing (no row written)
 * - provider_unavailable: every model failed (HTTP error, network)
 * - rate_limited:         every model failed and the last one was rate limited (HTTP 429)
 * - timeout:              the model didn't answer in time
 * - invalid_output:       output didn't match the schema, even after one repair
 * - cancelled:            the caller aborted (the user pressed Cancel) before the model answered.
 *                         Refunded, but counts toward the per-user daily cap (reserve_usage).
 * - filtered:             the answer was valid, but the task's post-filter left too little to use
 *                         (e.g. an application email with under 3 safe sentences). Refunded;
 *                         the caller falls back to code (the free template).
 */
export type AiErrorCode =
  | "disabled"
  | "misconfigured"
  | "provider_unavailable"
  | "rate_limited"
  | "timeout"
  | "invalid_output"
  | "save_failed"
  | "save_rejected"
  | "cancelled"
  | "filtered";

export class AiError extends Error {
  readonly code: AiErrorCode;
  /**
   * What each attempt ran into, safe to log: model ids, HTTP statuses, provider
   * error codes and schema paths only (never prompt or output text), e.g.
   * ["openai/gpt-oss-120b: schema suggestions.4.before invalid_type", "openai/gpt-oss-120b: http 429"].
   */
  readonly attempts: readonly string[];
  constructor(code: AiErrorCode, message?: string, options?: { cause?: unknown; attempts?: readonly string[] }) {
    super(message ?? code, options);
    this.name = "AiError";
    this.code = code;
    this.attempts = options?.attempts ?? [];
  }
}

/** The reservation was refused (quota, limits, consent, global cap). Nothing was charged. */
export class QuotaError extends Error {
  readonly reason: QuotaReason;
  constructor(reason: QuotaReason) {
    super(`AI usage refused: ${reason}`);
    this.name = "QuotaError";
    this.reason = reason;
  }
}
