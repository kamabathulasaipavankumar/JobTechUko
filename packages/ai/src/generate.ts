import { APICallError, generateText, NoObjectGeneratedError, Output } from "ai";
import { AiError } from "./errors";
import type { ModelRef } from "./providers";
import type { AiTask } from "./task";

export type GenerateResult<O> = {
  data: O;
  provider: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
};

export const DEFAULT_TIMEOUT_MS = 45_000;

/**
 * Calls the models in order and returns schema-valid output.
 * - Provider failure (HTTP error, rate limit, network, timeout): move to the next model.
 * - Invalid output (not JSON, fails the zod schema, or the provider's own JSON
 *   validation rejected it): ONE repair call to the same model, with the
 *   validation problem appended. A second invalid answer ends the call.
 * - So at most one call per model plus that one repair: a repair that hits a
 *   rate limit still gets the fallback model (it has its own per-minute budget).
 * - The AiError carries `attempts`: a safe summary per call, for logs.
 * - `signal` (the caller's, e.g. the request's): when it aborts, the call in
 *   flight stops and AiError("cancelled") is thrown at once (no fallback, no repair).
 */
export async function generateStructured<I, O>({
  task,
  input,
  models,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  signal,
}: {
  task: AiTask<I, O>;
  input: I;
  models: ModelRef[];
  timeoutMs?: number;
  signal?: AbortSignal;
}): Promise<GenerateResult<O>> {
  if (models.length === 0) throw new AiError("misconfigured", "No models configured");
  const prompt = task.prompt(input);
  const maxCalls = models.length + 1;

  let index = 0;
  let calls = 0;
  let repairNote: string | undefined;
  let repaired = false;
  let lastError: unknown;
  let rateLimited = false;
  let lastTimedOut = false;
  const attempts: string[] = [];

  while (index < models.length && calls < maxCalls) {
    if (signal?.aborted) throw cancelled(attempts);
    const ref = models[index]!;
    calls++;
    const started = Date.now();
    try {
      const result = await generateText({
        model: ref.model,
        instructions: task.instructions,
        prompt: repairNote ? `${prompt}\n\n${repairNote}` : prompt,
        output: Output.object({ schema: task.wire?.schema ?? task.schema }),
        maxRetries: 0, // retries and fallback are ours (one each)
        maxOutputTokens: task.maxOutputTokens ?? 2_000,
        abortSignal: signal ? AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]) : AbortSignal.timeout(timeoutMs),
        providerOptions: {
          groq: { structuredOutputs: true, strictJsonSchema: task.strictSchema ?? false, reasoningEffort: "low" },
        },
      });
      // Belt and braces: validate again with our own schema (after converting a wire shape).
      const candidate = task.wire ? task.wire.fromWire(result.output) : result.output;
      const checked = task.schema.safeParse(candidate);
      if (!checked.success) throw new InvalidOutput(checked.error.issues);
      return {
        data: checked.data,
        provider: ref.provider,
        model: ref.modelId,
        inputTokens: result.usage.inputTokens ?? 0,
        outputTokens: result.usage.outputTokens ?? 0,
        latencyMs: Date.now() - started,
      };
    } catch (error) {
      if (signal?.aborted) throw cancelled(attempts, error);
      lastError = error;
      attempts.push(`${ref.modelId}: ${describeFailure(error)}`);
      if (isInvalidOutput(error)) {
        if (repaired) {
          throw new AiError("invalid_output", "Model output failed validation after one repair", { cause: error, attempts });
        }
        repaired = true;
        const problems = issueSummary(findIssues(error), true);
        repairNote =
          "Your previous answer was not valid for the required JSON schema" +
          (problems ? ` (${problems.slice(0, 400)})` : "") +
          ". Answer again with only a JSON object that matches the schema exactly.";
        continue; // same model
      }
      if (isRateLimited(error)) rateLimited = true;
      lastTimedOut = isTimeout(error);
      index++; // provider failure: next model
    }
  }
  const code = lastTimedOut ? "timeout" : rateLimited ? "rate_limited" : "provider_unavailable";
  throw new AiError(code, "All AI models failed", { cause: lastError, attempts });
}

function cancelled(attempts: string[], cause?: unknown): AiError {
  return new AiError("cancelled", "Cancelled by the caller", { cause, attempts: [...attempts, "cancelled"] });
}

type Issue = { path: readonly PropertyKey[]; code?: string; message?: string };

class InvalidOutput extends Error {
  constructor(readonly issues: readonly Issue[]) {
    super("Output failed validation");
    this.name = "InvalidOutput";
  }
}

function isInvalidOutput(error: unknown): boolean {
  return error instanceof InvalidOutput || NoObjectGeneratedError.isInstance(error) || providerErrorCode(error) === "json_validate_failed";
}

function isRateLimited(error: unknown): boolean {
  return APICallError.isInstance(error) && error.statusCode === 429;
}

function isTimeout(error: unknown): boolean {
  return error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
}

/** The provider's machine-readable error code (e.g. Groq's "json_validate_failed"), if any. */
function providerErrorCode(error: unknown): string | undefined {
  if (!APICallError.isInstance(error) || !error.responseBody) return undefined;
  try {
    const code = (JSON.parse(error.responseBody) as { error?: { code?: unknown } })?.error?.code;
    return typeof code === "string" && /^[a-z0-9_]{1,60}$/.test(code) ? code : undefined;
  } catch {
    return undefined;
  }
}

/** Zod issues behind an invalid-output error (ours, or the AI SDK's wrapped ZodError). */
function findIssues(error: unknown): readonly Issue[] {
  let current: unknown = error;
  for (let depth = 0; current && depth < 6; depth++) {
    const issues = (current as { issues?: unknown }).issues;
    if (Array.isArray(issues)) return issues as Issue[];
    current = (current as { cause?: unknown }).cause;
  }
  return [];
}

/**
 * "suggestions.4.before invalid_type; …". Paths are schema keys and array
 * indexes, and codes are zod's: no prompt or output text, so safe to log.
 * `withMessages` adds zod's messages (for the repair prompt, not for logs).
 */
function issueSummary(issues: readonly Issue[], withMessages = false): string {
  return issues
    .slice(0, 6)
    .map((i) => {
      const path = i.path.map(String).join(".") || "(root)";
      return withMessages ? `${path}: ${i.message ?? i.code}` : `${path} ${i.code ?? "invalid"}`;
    })
    .join("; ");
}

/** One safe line per failed attempt, for logs (see AiError.attempts). */
export function describeFailure(error: unknown): string {
  if (isTimeout(error)) return "timeout";
  if (APICallError.isInstance(error)) {
    const code = providerErrorCode(error);
    return `http ${error.statusCode ?? "?"}${code ? ` ${code}` : ""}`;
  }
  if (isInvalidOutput(error)) {
    const issues = issueSummary(findIssues(error));
    if (issues) return `schema ${issues}`;
    const finish = NoObjectGeneratedError.isInstance(error) ? error.finishReason : undefined;
    return `no valid JSON${finish ? ` (finish ${String(finish)})` : ""}`;
  }
  return error instanceof Error ? error.name : "unknown";
}
