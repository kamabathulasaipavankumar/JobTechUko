import "server-only";
import type { CompletionMeta, Reservation, ReserveOptions, UsageLedger } from "@jobtechuko/ai";
import { QUOTA_REASONS, type AiFeature } from "@jobtechuko/shared";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";

const ReservationSchema = z.union([
  z.object({ ok: z.literal(true), id: z.uuid(), source: z.enum(["plan", "topup", "unmetered"]) }),
  z.object({ ok: z.literal(false), reason: z.enum(QUOTA_REASONS) }),
]);

/** UsageLedger backed by the server-only database functions (service role). */
export const supabaseLedger: UsageLedger = Object.freeze({
  async reserve(userId: string, feature: AiFeature, globalDailyCap: number, options: ReserveOptions): Promise<Reservation> {
    const { data, error } = await createAdminClient().rpc("reserve_usage", {
      p_user: userId,
      p_feature: feature,
      p_global_daily_cap: globalDailyCap,
      p_counts_toward_global: options.countsTowardGlobal,
    });
    if (error) throw new Error(`reserve_usage failed: ${error.code ?? "unknown"}`);
    return ReservationSchema.parse(data);
  },

  async complete(id: string, meta: CompletionMeta): Promise<boolean> {
    const { data, error } = await createAdminClient().rpc("complete_usage", {
      p_id: id,
      p_provider: meta.provider,
      p_model: meta.model,
      p_input_tokens: meta.inputTokens,
      p_output_tokens: meta.outputTokens,
      p_latency_ms: meta.latencyMs,
      p_dropped_suggestions: meta.droppedSuggestions,
    });
    if (error) throw new Error(`complete_usage failed: ${error.code ?? "unknown"}`);
    return data === true;
  },

  async refund(id: string, errorCode: string): Promise<boolean> {
    const { data, error } = await createAdminClient().rpc("refund_usage", { p_id: id, p_error: errorCode });
    if (error) throw new Error(`refund_usage failed: ${error.code ?? "unknown"}`);
    return data === true;
  },
});
