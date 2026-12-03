import type { QuotaReason } from "@resumora/shared";

/**
 * Why an AI call didn't produce a result. Codes are stored in ai_usage.error
 * (never prompt text) and mapped to friendly messages by the app.
 * - disabled:             AI_ENABLED is off (no usage row is written)
 * - misconfigured:        AI is on but a key or model is missing (no row written)
 * - provider_unavailable: every model failed (HTTP error, rate limit, network)
 * - timeout:              the model didn't answer in time
 * - invalid_output:       output didn't match the schema, even after one repair
 */
export type AiErrorCode = "disabled" | "misconfigured" | "provider_unavailable" | "timeout" | "invalid_output";

export class AiError extends Error {
  readonly code: AiErrorCode;
  constructor(code: AiErrorCode, message?: string, options?: { cause?: unknown }) {
    super(message ?? code, options);
    this.name = "AiError";
    this.code = code;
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
