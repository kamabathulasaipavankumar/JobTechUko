import "server-only";
import { parseAiConfig, type AiConfig } from "@jobtechuko/ai";
import { parseIdList } from "@/lib/ai/messages";

/**
 * Server-only settings (never NEXT_PUBLIC_). Read lazily at call time, so
 * `next build` (CI uses no secrets) works without any of them:
 * - SUPABASE_SECRET_KEY: service-role key for account deletion and usage functions (lib/supabase/admin.ts)
 * - AI_* / GROQ_* / GEMINI_*: see @jobtechuko/ai parseAiConfig
 * - AI_HEALTHCHECK_USER_IDS: comma-separated user ids allowed on /account/ai-health
 */

// Literal process.env reads (no dynamic keys), parsed once per server instance.
let aiConfig: AiConfig | undefined;

export function getAiConfig(): AiConfig {
  aiConfig ??= parseAiConfig({
    AI_ENABLED: process.env.AI_ENABLED,
    AI_PROVIDER: process.env.AI_PROVIDER,
    GROQ_API_KEY: process.env.GROQ_API_KEY,
    GROQ_MODEL_MAIN: process.env.GROQ_MODEL_MAIN,
    GROQ_MODEL_FALLBACK: process.env.GROQ_MODEL_FALLBACK,
    GEMINI_ENABLED: process.env.GEMINI_ENABLED,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    GEMINI_MODEL: process.env.GEMINI_MODEL,
    AI_GLOBAL_DAILY_CAP: process.env.AI_GLOBAL_DAILY_CAP,
  });
  return aiConfig;
}

export function getSupabaseSecretKey(): string {
  const key = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!key) throw new Error("SUPABASE_SECRET_KEY is not set (server-only; see apps/web/.env.example)");
  if (!key.startsWith("sb_secret_")) throw new Error("SUPABASE_SECRET_KEY must be a secret key (sb_secret_…)");
  return key;
}

export function getHealthCheckUserIds(): ReadonlySet<string> {
  return parseIdList(process.env.AI_HEALTHCHECK_USER_IDS);
}
