import { isServerSaveFailure } from "./save-failure";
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
export type PostProcess<O, P> = (
  data: O,
  tools: PostProcessTools,
) => Processed<P> | Promise<Processed<P>>;

export type Processed<P> = { data: P; droppedSuggestions?: number };

/**
 * What a post-process step may do besides checking: `followUp` makes ONE more
 * model call inside the same reservation (e.g. tailoring's repair round): same
 * models, timeout and cancel signal, its tokens added to the usage row, never
 * metered as a call of its own. It throws like generateStructured; the step
 * decides what a failed follow-up means (tailoring keeps the first answer).
 */
export type PostProcessTools = {
  followUp: <I2, O2>(task: AiTask<I2, O2>, input: I2) => Promise<O2>;
};

/**
 * Real progress, for a progress UI (no timers): `reserved` (quota taken, the
 * model is being called), `answered` (valid output received; from here the
 * call counts even if the caller cancels), `checked` (post-process done,
 * about to complete).
 */
export type AiProgress = "reserved" | "answered" | "checked";

/**
 * THE way to call a model: reserve -> call -> validate -> (post-process) -> complete, or refund.
 *
 * 1. Kill switch / misconfiguration: throw before reserving (no usage row).
 * 2. Reserve atomically (quota, top-up, daily limits, global cap); refused -> QuotaError.
 *    Fake-provider calls don't count toward (or hit) the global daily cap.
 * 3. Call with fallback and one repair (generateStructured).
 * 4. Post-process (optional; may make one follow-up call in the same
 *    reservation), then complete (tokens, model, dropped count).
 *    Any failure -> refund (at most once), then rethrow.
 * `signal` cancels the model call: refunded with code "cancelled" (which
 * counts toward the per-user daily cap, not the quota). Once the model has
 * answered, the call completes and counts even if the signal aborts later.
 */
export async function runMeteredTask<I, O, P = O>({
  config,
  ledger,
  userId,
  task,
  input,
  postProcess,
  persist,
  modelOptions,
  models,
  timeoutMs,
  signal,
  onProgress,
  onRefundError,
  resource,
}: {
  config: AiConfig;
  ledger: UsageLedger;
  userId: string;
  task: AiTask<I, O>;
  input: I;
  postProcess?: PostProcess<O, P>;
  /** Required writes run while the reservation is still refundable. */
  persist?: (result: MeteredResult<P>) => Promise<void>;
  modelOptions?: ModelOptions;
  /** Tests only: use these models instead of the configured ones. */
  models?: ModelRef[];
  timeoutMs?: number;
  /** The caller's abort signal (e.g. the HTTP request's). */
  signal?: AbortSignal;
  onProgress?: (step: AiProgress) => void;
  /** Called if a refund itself fails (e.g. database down); default logs to console. */
  onRefundError?: (error: unknown) => void;
  /** One call at a time for this resource (see ReserveOptions.resource); refused -> QuotaError("in_progress"). */
  resource?: string;
}): Promise<MeteredResult<P>> {
  if (!config.enabled) throw new AiError("disabled", "AI is switched off");
  if (config.problem) throw new AiError("misconfigured", config.problem);

  const reservation = await ledger.reserve(userId, task.feature, config.globalDailyCap, {
    countsTowardGlobal: config.provider !== "fake",
    ...(resource ? { resource } : {}),
  });
  if (!reservation.ok) throw new QuotaError(reservation.reason);

  let refundable = true;
  try {
    onProgress?.("reserved");
    const result = await generateStructured({
      task,
      input,
      models: models ?? createModels(config, task, input, modelOptions),
      timeoutMs,
      signal,
    });
    onProgress?.("answered");
    let extraIn = 0;
    let extraOut = 0;
    let followUps = 0;
    const tools: PostProcessTools = {
      followUp: async (followTask, followInput) => {
        if (++followUps > 1) throw new AiError("provider_unavailable", "At most one follow-up call");
        const more = await generateStructured({
          task: followTask,
          input: followInput,
          models: models ?? createModels(config, followTask, followInput, modelOptions),
          timeoutMs,
          signal,
        });
        extraIn += more.inputTokens;
        extraOut += more.outputTokens;
        return more.data;
      },
    };
    const processed: Processed<P> = postProcess
      ? await postProcess(result.data, tools)
      : { data: result.data as unknown as P, droppedSuggestions: undefined };
    onProgress?.("checked");
    const output = {
      ...result,
      data: processed.data,
      usageId: reservation.id,
      source: reservation.source,
      droppedSuggestions: processed.droppedSuggestions,
    };
    let rejected: AiError | undefined;
    if (persist) {
      try {
        await persist(output);
      } catch (cause) {
        if (isServerSaveFailure(cause)) throw new AiError("save_failed", "AI result save failed", { cause });
        // A client rejection consumes the call. Report it only after completing the charge.
        rejected = new AiError("save_rejected", "AI result save rejected");
        refundable = false; // Never turn a rejected save into a refund if completion also throws.
      }
    }
    await ledger.complete(reservation.id, {
      provider: result.provider,
      model: result.model,
      inputTokens: result.inputTokens + extraIn,
      outputTokens: result.outputTokens + extraOut,
      latencyMs: result.latencyMs,
      droppedSuggestions: processed.droppedSuggestions,
    });
    refundable = false;
    if (rejected) throw rejected;
    return output;
  } catch (error) {
    if (refundable) {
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
