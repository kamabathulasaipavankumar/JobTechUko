import type { AiFeature, QuotaReason } from "@jobtechuko/shared";

export type Reservation =
  | { ok: true; id: string; source: "plan" | "topup" | "unmetered" }
  | { ok: false; reason: QuotaReason };

export type CompletionMeta = {
  provider: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  /** AI suggestions removed by the task's post-filter (a count only, never content). */
  droppedSuggestions?: number;
};

export type ReserveOptions = {
  /**
   * False for calls that must not count toward (or be blocked by) the global
   * daily cap: the fake provider (CI, e2e). The database also exempts plans
   * with counts_toward_global = false (the internal test plan).
   */
  countsTowardGlobal: boolean;
  /**
   * One call at a time per resource (reserve_usage `p_resource`), e.g. the
   * tailored copy an application email is drafted for: while one is pending,
   * another for the same user, feature and resource is refused as
   * `in_progress` before anything is charged.
   */
  resource?: string;
};

/**
 * Where usage is reserved and settled. The web app implements it with the
 * server-only database functions (reserve_usage, complete_usage, refund_usage);
 * tests use the in-memory ledger in ./testing.
 */
export interface UsageLedger {
  reserve(userId: string, feature: AiFeature, globalDailyCap: number, options: ReserveOptions): Promise<Reservation>;
  complete(id: string, meta: CompletionMeta): Promise<boolean>;
  refund(id: string, errorCode: string): Promise<boolean>;
}
