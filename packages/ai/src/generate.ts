import { generateText, NoObjectGeneratedError, Output } from "ai";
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
 * - Invalid output (not JSON, or fails the zod schema): ONE repair call to the same
 *   model, with the validation problem appended.
 * - At most `models.length` calls plus that one repair, and never more than 2 calls
 *   unless an extra (Gemini) fallback is configured.
 */
export async function generateStructured<I, O>({
  task,
  input,
  models,
  timeoutMs = DEFAULT_TIMEOUT_MS,
}: {
  task: AiTask<I, O>;
  input: I;
  models: ModelRef[];
  timeoutMs?: number;
}): Promise<GenerateResult<O>> {
  if (models.length === 0) throw new AiError("misconfigured", "No models configured");
  const prompt = task.prompt(input);
  const maxCalls = Math.max(2, models.length);

  let index = 0;
  let calls = 0;
  let repairNote: string | undefined;
  let repaired = false;
  let lastError: unknown;
  let lastCode: "provider_unavailable" | "timeout" = "provider_unavailable";

  while (index < models.length && calls < maxCalls) {
    const ref = models[index]!;
    calls++;
    const started = Date.now();
    try {
      const result = await generateText({
        model: ref.model,
        instructions: task.instructions,
        prompt: repairNote ? `${prompt}\n\n${repairNote}` : prompt,
        output: Output.object({ schema: task.schema }),
        maxRetries: 0, // retries and fallback are ours (one each)
        maxOutputTokens: task.maxOutputTokens ?? 2_000,
        abortSignal: AbortSignal.timeout(timeoutMs),
        providerOptions: {
          groq: { structuredOutputs: true, strictJsonSchema: task.strictSchema ?? false, reasoningEffort: "low" },
        },
      });
      // Belt and braces: validate again with our own schema.
      const checked = task.schema.safeParse(result.output);
      if (!checked.success) {
        throw new InvalidOutput(checked.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`).join("; "));
      }
      return {
        data: checked.data,
        provider: ref.provider,
        model: ref.modelId,
        inputTokens: result.usage.inputTokens ?? 0,
        outputTokens: result.usage.outputTokens ?? 0,
        latencyMs: Date.now() - started,
      };
    } catch (error) {
      lastError = error;
      if (isInvalidOutput(error)) {
        if (repaired) throw new AiError("invalid_output", "Model output failed validation after one repair", { cause: error });
        repaired = true;
        repairNote =
          "Your previous answer was not valid for the required JSON schema" +
          (error instanceof InvalidOutput ? ` (${error.message.slice(0, 400)})` : "") +
          ". Answer again with only a JSON object that matches the schema exactly.";
        continue; // same model
      }
      lastCode = isTimeout(error) ? "timeout" : "provider_unavailable";
      index++; // provider failure: next model
    }
  }
  throw new AiError(lastCode, "All AI models failed", { cause: lastError });
}

class InvalidOutput extends Error {}

function isInvalidOutput(error: unknown): boolean {
  return error instanceof InvalidOutput || NoObjectGeneratedError.isInstance(error);
}

function isTimeout(error: unknown): boolean {
  return error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
}
