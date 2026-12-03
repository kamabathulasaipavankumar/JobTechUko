import type { AiConfig } from "./config";
import { AiError, QuotaError } from "./errors";
import { generateStructured, type GenerateResult } from "./generate";
import type { Reservation, UsageLedger } from "./ledger";
import { createModels, type ModelOptions, type ModelRef } from "./providers";
import type { AiTask } from "./task";

export type MeteredResult<O> = GenerateResult<O> & {
  usageId: string;
  source: Extract<Reservation, { ok: true }>["source"];
};

/**
 * THE way to call a model: reserve -> call -> validate -> complete, or refund.
 *
 * 1. Kill switch / misconfiguration: throw before reserving (no usage row).
 * 2. Reserve atomically (quota, top-up, daily limits, global cap); refused -> QuotaError.
 * 3. Call with fallback and one repair (generateStructured).
 * 4. Success -> complete (tokens, model). Any failure -> refund (at most once), then rethrow.
 */
export async function runMeteredTask<I, O>({
  config,
  ledger,
  userId,
  task,
  input,
  modelOptions,
  models,
  timeoutMs,
  onRefundError,
}: {
  config: AiConfig;
  ledger: UsageLedger;
  userId: string;
  task: AiTask<I, O>;
  input: I;
  modelOptions?: ModelOptions;
  /** Tests only: use these models instead of the configured ones. */
  models?: ModelRef[];
  timeoutMs?: number;
  /** Called if a refund itself fails (e.g. database down); default logs to console. */
  onRefundError?: (error: unknown) => void;
}): Promise<MeteredResult<O>> {
  if (!config.enabled) throw new AiError("disabled", "AI is switched off");
  if (config.problem) throw new AiError("misconfigured", config.problem);

  const reservation = await ledger.reserve(userId, task.feature, config.globalDailyCap);
  if (!reservation.ok) throw new QuotaError(reservation.reason);

  let completed = false;
  try {
    const result = await generateStructured({
      task,
      input,
      models: models ?? createModels(config, task, input, modelOptions),
      timeoutMs,
    });
    await ledger.complete(reservation.id, {
      provider: result.provider,
      model: result.model,
      inputTokens: result.inputTokens,
      outputTokens: result.outputTokens,
      latencyMs: result.latencyMs,
    });
    completed = true;
    return { ...result, usageId: reservation.id, source: reservation.source };
  } catch (error) {
    if (!completed) {
      const code = error instanceof AiError ? error.code : "provider_unavailable";
      try {
        await ledger.refund(reservation.id, code);
      } catch (refundError) {
        // The row stays pending and stops counting after 15 minutes (expired by reserve_usage).
        (onRefundError ?? ((e) => console.error("AI usage refund failed", e)))(refundError);
      }
    }
    throw error instanceof AiError ? error : new AiError("provider_unavailable", "AI call failed", { cause: error });
  }
}
