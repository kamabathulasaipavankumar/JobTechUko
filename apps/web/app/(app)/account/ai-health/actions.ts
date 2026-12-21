"use server";

import { healthCheckTask } from "@jobtechuko/ai";
import { randomUUID } from "node:crypto";
import { getCurrentUser } from "@/lib/auth";
import { actionConsent, type ConsentRequired } from "@/lib/consent";
import { isHealthCheckUser } from "@/lib/ai/health";
import { aiErrorAttempts, aiErrorCode, aiErrorMessage } from "@/lib/ai/messages";
import { runAi } from "@/lib/ai/run";

export type HealthCheckResult =
  | {
      ok: true;
      provider: string;
      model: string;
      latencyMs: number;
      inputTokens: number;
      outputTokens: number;
      usageId: string;
      echoMatches: boolean;
    }
  | { ok: false; error: string; code: string };

/**
 * Runs the REAL AI path once (reserve -> model -> validate -> complete/refund),
 * for allow-listed accounts only. `simulateMainFailure` makes the main model
 * fail without a request, so the Groq fallback model answers.
 */
export async function runHealthCheck(simulateMainFailure: boolean): Promise<HealthCheckResult | ConsentRequired> {
  const user = await getCurrentUser();
  const denial = await actionConsent(user.id);
  if (denial) return denial;
  if (!isHealthCheckUser(user.id)) return { ok: false, error: "Not available.", code: "forbidden" };

  const nonce = randomUUID().slice(0, 8);
  try {
    const result = await runAi(healthCheckTask, { nonce }, { modelOptions: { simulateMainFailure: simulateMainFailure === true } });
    return {
      ok: true,
      provider: result.provider,
      model: result.model,
      latencyMs: result.latencyMs,
      inputTokens: result.inputTokens,
      outputTokens: result.outputTokens,
      usageId: result.usageId,
      echoMatches: result.data.echo === nonce,
    };
  } catch (error) {
    const code = aiErrorCode(error);
    console.error("AI health check failed", code, aiErrorAttempts(error));
    return { ok: false, error: aiErrorMessage(error), code };
  }
}
