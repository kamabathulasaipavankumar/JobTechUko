import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createGroq } from "@ai-sdk/groq";
import { APICallError, type LanguageModel } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import type { AiConfig } from "./config";
import type { AiTask } from "./task";

/** A model plus the labels we record in ai_usage. */
export type ModelRef = { provider: string; modelId: string; model: LanguageModel };

export type ModelOptions = {
  /**
   * Health check only: make the main model fail (simulated 503, no request sent)
   * so the fallback path can be tested on demand.
   */
  simulateMainFailure?: boolean;
};

/**
 * The models to try, in order: Groq main, Groq fallback, then Gemini (only
 * when GEMINI_ENABLED). The fake provider answers with the task's `fake()`
 * output, so CI and e2e need no keys.
 */
export function createModels<I, O>(config: AiConfig, task: AiTask<I, O>, input: I, options: ModelOptions = {}): ModelRef[] {
  let chain: ModelRef[];
  if (config.provider === "fake") {
    const output = task.fake(input);
    const text = JSON.stringify(task.wire ? task.wire.toWire(output) : output);
    chain = [fakeModel("main", text, task.fakeDelayMs), fakeModel("fallback", text, task.fakeDelayMs)];
  } else {
    const groq = createGroq({ apiKey: config.groq.apiKey });
    chain = [
      { provider: "groq", modelId: config.groq.mainModel, model: groq(config.groq.mainModel) },
      { provider: "groq", modelId: config.groq.fallbackModel, model: groq(config.groq.fallbackModel) },
    ];
    if (config.gemini.enabled && config.gemini.apiKey && config.gemini.model) {
      const google = createGoogleGenerativeAI({ apiKey: config.gemini.apiKey });
      chain.push({ provider: "google", modelId: config.gemini.model, model: google(config.gemini.model) });
    }
  }
  if (options.simulateMainFailure && chain[0]) {
    chain[0] = { ...chain[0], model: failingModel(chain[0].modelId) };
  }
  return chain;
}

/** Answers every call with `text` (zero tokens), after `delayMs` if given (cancel stops the wait). */
export function fakeModel(modelId: string, text: string, delayMs = 0): ModelRef {
  return {
    provider: "fake",
    modelId,
    model: new MockLanguageModelV4({
      provider: "fake",
      modelId,
      doGenerate: async ({ abortSignal }) => {
        if (delayMs > 0) await wait(delayMs, abortSignal);
        return {
          content: [{ type: "text", text }],
          finishReason: { unified: "stop", raw: undefined },
          usage: {
            inputTokens: { total: 0, noCache: 0, cacheRead: undefined, cacheWrite: undefined },
            outputTokens: { total: 0, text: 0, reasoning: undefined },
          },
          warnings: [],
        };
      },
    }),
  };
}

function wait(ms: number, signal: AbortSignal | undefined): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", stop);
      resolve();
    }, ms);
    const stop = () => {
      clearTimeout(timer);
      reject(signal?.reason);
    };
    signal?.addEventListener("abort", stop, { once: true });
  });
}

/** Always fails like an unavailable provider (HTTP 503). */
export function failingModel(modelId: string): LanguageModel {
  return new MockLanguageModelV4({
    provider: "simulated",
    modelId,
    doGenerate: async () => {
      throw new APICallError({
        message: "Simulated main model failure",
        url: "simulated://main",
        requestBodyValues: {},
        statusCode: 503,
        isRetryable: true,
      });
    },
  });
}
