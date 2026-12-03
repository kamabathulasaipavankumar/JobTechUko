import "server-only";
import { getAiConfig, getHealthCheckUserIds } from "@/lib/env.server";

/** Only accounts listed in AI_HEALTHCHECK_USER_IDS may open /account/ai-health. */
export function isHealthCheckUser(userId: string): boolean {
  return getHealthCheckUserIds().has(userId.toLowerCase());
}

/** Non-secret view of the AI settings for the health-check page (never keys). */
export function aiStatusSummary() {
  const c = getAiConfig();
  return {
    enabled: c.enabled,
    provider: c.provider,
    mainModel: c.groq.mainModel,
    fallbackModel: c.groq.fallbackModel,
    geminiEnabled: c.gemini.enabled,
    globalDailyCap: c.globalDailyCap,
    groqKeySet: Boolean(c.groq.apiKey),
    problem: c.problem ?? null,
  };
}
