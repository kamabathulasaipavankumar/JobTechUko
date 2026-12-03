import type { AiFeature, QuotaReason } from "@resumora/shared";

export type Reservation =
  | { ok: true; id: string; source: "plan" | "topup" | "unmetered" }
  | { ok: false; reason: QuotaReason };

export type CompletionMeta = {
  provider: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
};

/**
 * Where usage is reserved and settled. The web app implements it with the
 * server-only database functions (reserve_usage, complete_usage, refund_usage);
 * tests use the in-memory ledger in ./testing.
 */
export interface UsageLedger {
  reserve(userId: string, feature: AiFeature, globalDailyCap: number): Promise<Reservation>;
  complete(id: string, meta: CompletionMeta): Promise<boolean>;
  refund(id: string, errorCode: string): Promise<boolean>;
}
