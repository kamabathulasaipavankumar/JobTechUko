import type { AiFeature } from "@jobtechuko/shared";
import type { z } from "zod";

/**
 * One AI task: what it's metered as, what it must return, and how its prompt is
 * built. Every prompt must wrap user-supplied text with `untrusted()` from
 * @jobtechuko/shared and include `untrustedDataRule()` in `instructions`.
 */
export type AiTask<Input, Output> = {
  /** Stable name, e.g. "health-check". */
  name: string;
  /** Bump when the prompt changes meaningfully (for evals and logs). */
  version: number;
  feature: AiFeature;
  /** zod schema the model output must satisfy. */
  schema: z.ZodType<Output>;
  /** System instructions (trusted, written by us). */
  instructions: string;
  /** The user message; wraps every piece of user text with untrusted(). */
  prompt: (input: Input) => string;
  /** Deterministic, schema-valid output for the fake provider (CI, e2e). */
  fake: (input: Input) => Output;
  maxOutputTokens?: number;
  /**
   * Fake provider only: how long its answer takes (ms), so e2e can start a
   * second request while the first is still running. The caller's cancel
   * still stops it at once. Never used with a real model.
   */
  fakeDelayMs?: number;
  /**
   * Strict JSON-schema decoding on the provider (the model can't produce a
   * wrong shape or enum value). Only for schemas where every property is
   * required (no optional fields), which strict mode demands: use `wire` when
   * `schema` has optional fields.
   */
  strictSchema?: boolean;
  /**
   * A provider-facing shape, when `schema` can't be sent as is (e.g. strict
   * mode needs `null` instead of optional fields). The model is asked for
   * `wire.schema`; `fromWire` turns its answer into a candidate that `schema`
   * then validates; `toWire` turns `fake()` output into the wire shape.
   */
  wire?: WireFormat<Output>;
};

export type WireFormat<Output> = {
  schema: z.ZodType;
  fromWire: (value: unknown) => unknown;
  toWire: (output: Output) => unknown;
};

export function defineTask<Input, Output>(task: AiTask<Input, Output>): AiTask<Input, Output> {
  return Object.freeze(task);
}
