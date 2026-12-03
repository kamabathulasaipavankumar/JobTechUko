import { z } from "zod";

/**
 * AI configuration, parsed from an env-like object the app passes in (this
 * package never reads process.env). Missing values never throw at import or
 * build time: AI is simply off, or reported as misconfigured when called.
 */

const bool = z
  .enum(["true", "false", "1", "0", ""])
  .optional()
  .transform((v) => v === "true" || v === "1");

const optionalText = z
  .string()
  .optional()
  .transform((v) => (v && v.trim() ? v.trim() : undefined));

export const AiEnvSchema = z.object({
  AI_ENABLED: bool,
  AI_PROVIDER: z.enum(["groq", "fake"]).optional().default("groq"),
  GROQ_API_KEY: optionalText,
  GROQ_MODEL_MAIN: optionalText,
  GROQ_MODEL_FALLBACK: optionalText,
  GEMINI_ENABLED: bool,
  GEMINI_API_KEY: optionalText,
  GEMINI_MODEL: optionalText,
  AI_GLOBAL_DAILY_CAP: z.coerce.number().int().min(0).optional(),
});

export type AiConfig = {
  /** Kill switch. When false, no reservation is made and no model is called. */
  enabled: boolean;
  provider: "groq" | "fake";
  groq: { apiKey?: string; mainModel: string; fallbackModel: string };
  gemini: { enabled: boolean; apiKey?: string; model?: string };
  /** Max reservations per India day across all users; 0 means none. */
  globalDailyCap: number;
  /** Set when AI is enabled but can't work (e.g. no key). Calls fail with `misconfigured`. */
  problem?: string;
};

/** Production-tier Groq models with strict JSON-schema output (overridable by env). */
export const DEFAULT_GROQ_MAIN_MODEL = "openai/gpt-oss-120b";
export const DEFAULT_GROQ_FALLBACK_MODEL = "openai/gpt-oss-20b";
export const DEFAULT_GLOBAL_DAILY_CAP = 200;

export function parseAiConfig(env: Record<string, string | undefined>): AiConfig {
  const parsed = AiEnvSchema.safeParse(env);
  if (!parsed.success) {
    return {
      enabled: false,
      provider: "fake",
      groq: { mainModel: DEFAULT_GROQ_MAIN_MODEL, fallbackModel: DEFAULT_GROQ_FALLBACK_MODEL },
      gemini: { enabled: false },
      globalDailyCap: 0,
      problem: `Invalid AI settings: ${parsed.error.issues.map((i) => i.path.join(".")).join(", ")}`,
    };
  }
  const e = parsed.data;
  const config: AiConfig = {
    enabled: e.AI_ENABLED,
    provider: e.AI_PROVIDER,
    groq: {
      apiKey: e.GROQ_API_KEY,
      mainModel: e.GROQ_MODEL_MAIN ?? DEFAULT_GROQ_MAIN_MODEL,
      fallbackModel: e.GROQ_MODEL_FALLBACK ?? DEFAULT_GROQ_FALLBACK_MODEL,
    },
    gemini: { enabled: e.GEMINI_ENABLED, apiKey: e.GEMINI_API_KEY, model: e.GEMINI_MODEL },
    globalDailyCap: e.AI_GLOBAL_DAILY_CAP ?? DEFAULT_GLOBAL_DAILY_CAP,
  };

  if (config.enabled && config.provider === "groq" && !config.groq.apiKey) {
    config.problem = "AI_ENABLED is true but GROQ_API_KEY is not set";
  } else if (config.enabled && config.gemini.enabled && (!config.gemini.apiKey || !config.gemini.model)) {
    config.problem = "GEMINI_ENABLED is true but GEMINI_API_KEY or GEMINI_MODEL is not set";
  }
  return config;
}
