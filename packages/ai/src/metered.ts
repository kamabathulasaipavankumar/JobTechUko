import type { AiConfig } from "./config";
import { AiError, QuotaError } from "./errors";
import { generateStructured, type GenerateResult } from "./generate";
import type { Reservation, UsageLedger } from "./ledger";
import { createModels, type ModelOptions, type ModelRef } from "./providers";
import type { AiTask } from "./task";

export type MeteredResult<O> = GenerateResult<O> & {
  usageId: string;
  source: Extract<Reservation, { ok: true }>["source"];
  /** Count reported by the post-process step (e.g. never-invent drops), if any. */
  droppedSuggestions?: number;
};

/**
 * Optional step after validation and BEFORE `complete`: e.g. drop proposals
 * that fail the never-invent check. Its count is recorded on the usage row.
 * If it throws, the call is refunded like any other failure.
 */
export type PostProcess<O, P> = (data: O) => { data: P; droppedSuggestions?: number };

/**
 * THE way to call a model: reserve -> call -> validate -> (post-process) -> complete, or refund.
 *
 * 1. Kill switch / misconfiguration: throw before reserving (no usage row).
 * 2. Reserve atomically (quota, top-up, daily limits, global cap); refused -> QuotaError.
 *    Fake-provider calls don't count toward (or hit) the global daily cap.
 * 3. Call with fallback and one repair (generateStructured).
 * 4. Post-process (optional), then complete (tokens, model, dropped count).
 *    Any failure -> refund (at most once), then rethrow.
 */
export async function runMeteredTask<I, O, P = O>({
  config,
  ledger,
  userId,
  task,
  input,
  postProcess,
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
  postProcess?: PostProcess<O, P>;
  modelOptions?: ModelOptions;
  /** Tests only: use these models instead of the configured ones. */
  models?: ModelRef[];
  timeoutMs?: number;
  /** Called if a refund itself fails (e.g. database down); default logs to console. */
  onRefundError?: (error: unknown) => void;
}): Promise<MeteredResult<P>> {
  if (!config.enabled) throw new AiError("disabled", "AI is switched off");
  if (config.problem) throw new AiError("misconfigured", config.problem);

  const reservation = await ledger.reserve(userId, task.feature, config.globalDailyCap, {
    countsTowardGlobal: config.provider !== "fake",
  });
  if (!reservation.ok) throw new QuotaError(reservation.reason);

  let completed = false;
  try {
    const result = await generateStructured({
      task,
      input,
      models: models ?? createModels(config, task, input, modelOptions),
      timeoutMs,
    });
    const processed = postProcess
      ? postProcess(result.data)
      : { data: result.data as unknown as P, droppedSuggestions: undefined };
    await ledger.complete(reservation.id, {
      provider: result.provider,
      model: result.model,
      inputTokens: result.inputTokens,
      outputTokens: result.outputTokens,
      latencyMs: result.latencyMs,
      droppedSuggestions: processed.droppedSuggestions,
    });
    completed = true;
    return {
      ...result,
      data: processed.data,
      usageId: reservation.id,
      source: reservation.source,
      droppedSuggestions: processed.droppedSuggestions,
    };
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
    // Anything else is our own bug (e.g. in postProcess) or the ledger: logged by type only.
    throw error instanceof AiError
      ? error
      : new AiError("provider_unavailable", "AI call failed", {
          cause: error,
          attempts: [`after model: ${error instanceof Error ? error.name : "unknown"}`],
        });
  }
}
