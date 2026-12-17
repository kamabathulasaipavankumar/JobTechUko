import "server-only";
import { runMeteredTask, type AiProgress, type AiTask, type MeteredResult, type ModelOptions, type PostProcess } from "@jobtechuko/ai";
import { getCurrentUser } from "@/lib/auth";
import { getAiConfig } from "@/lib/env.server";
import { supabaseLedger } from "./ledger";
import { aiErrorAttempts, aiErrorCode, aiErrorMessage } from "./messages";

/**
 * Run an AI task for the signed-in user: reserve -> call -> validate ->
 * complete or refund (see @jobtechuko/ai runMeteredTask). The only way app code
 * calls a model. Server Actions and Route Handlers only.
 */
export async function runAi<I, O, P = O>(
  task: AiTask<I, O>,
  input: I,
  options: {
    modelOptions?: ModelOptions;
    postProcess?: PostProcess<O, P>;
    persist?: (result: MeteredResult<P>) => Promise<void>;
    /** The request's signal: Cancel refunds with code "cancelled" (see runMeteredTask). */
    signal?: AbortSignal;
    onProgress?: (step: AiProgress) => void;
    /** One call at a time for this resource (e.g. a tailored copy's id); refused -> QuotaError("in_progress"). */
    resource?: string;
  } = {},
): Promise<MeteredResult<P>> {
  const user = await getCurrentUser();
  return runMeteredTask({
    config: getAiConfig(),
    ledger: supabaseLedger,
    userId: user.id,
    task,
    input,
    modelOptions: options.modelOptions,
    postProcess: options.postProcess,
    persist: options.persist,
    signal: options.signal,
    onProgress: options.onProgress,
    resource: options.resource,
  });
}

export type AiActionResult<T> = { ok: true; data: T } | { ok: false; error: string };

/** Wraps runAi for Server Actions: logs a code (never content) and returns a friendly message. */
export async function runAiAction<I, O, T>(
  task: AiTask<I, O>,
  input: I,
  map: (result: MeteredResult<O>) => T,
  modelOptions?: ModelOptions,
): Promise<AiActionResult<T>> {
  try {
    return { ok: true, data: map(await runAi(task, input, { modelOptions })) };
  } catch (error) {
    console.error(`AI task ${task.name} failed`, aiErrorCode(error), aiErrorAttempts(error));
    return { ok: false, error: aiErrorMessage(error) };
  }
}
