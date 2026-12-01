import { z } from "zod";

/**
 * Choices made in the landing-page tool card. Only these (never resume text,
 * files or job descriptions) travel in URLs: /signup?intent=…&source=…
 */
export const LandingIntentSchema = z.enum(["optimize", "edit", "build"]);
export const LandingSourceSchema = z.enum(["upload", "paste"]);

export const LandingChoiceSchema = z.object({
  intent: LandingIntentSchema,
  source: LandingSourceSchema.optional(),
});

export type LandingIntent = z.infer<typeof LandingIntentSchema>;
export type LandingSource = z.infer<typeof LandingSourceSchema>;
export type LandingChoice = z.infer<typeof LandingChoiceSchema>;

type ParamValue = string | string[] | null | undefined;
/** URLSearchParams-like (web or React Native) or a Next.js searchParams object. */
type ParamGetter = { get(key: string): string | null };
type ParamSource = ParamGetter | Record<string, ParamValue>;

function isGetter(params: ParamSource): params is ParamGetter {
  return typeof (params as ParamGetter).get === "function";
}

function first(value: ParamValue) {
  return Array.isArray(value) ? value[0] : (value ?? undefined);
}

/**
 * Reads a valid choice from URL params; anything unknown is dropped.
 * `source` only applies to intents that start from an existing resume.
 */
export function parseLandingChoice(params: ParamSource): LandingChoice | null {
  const get = (key: string) =>
    isGetter(params) ? (params.get(key) ?? undefined) : first(params[key]);

  const intent = LandingIntentSchema.safeParse(get("intent"));
  if (!intent.success) return null;
  const source = LandingSourceSchema.safeParse(get("source"));
  return {
    intent: intent.data,
    source: intent.data !== "build" && source.success ? source.data : undefined,
  };
}

/** Query string for a choice, e.g. "intent=optimize&source=upload" ("" if none). */
export function landingChoiceQuery(choice: LandingChoice | null): string {
  if (!choice) return "";
  // Values are enum-validated (URL-safe), so no encoding is needed.
  return choice.source ? `intent=${choice.intent}&source=${choice.source}` : `intent=${choice.intent}`;
}
