import type { AiFeature } from "@jobtechuko/shared";
import type { CompletionMeta, Reservation, ReserveOptions, UsageLedger } from "./ledger";

/** In-memory ledger for unit tests: records every call; quota via `refuse`. */
export class InMemoryLedger implements UsageLedger {
  readonly calls: Array<
    | { op: "reserve"; userId: string; feature: AiFeature; globalDailyCap: number; countsTowardGlobal: boolean; resource?: string }
    | { op: "complete"; id: string; meta: CompletionMeta }
    | { op: "refund"; id: string; errorCode: string }
  > = [];
  readonly rows = new Map<string, "pending" | "succeeded" | "refunded">();
  /** Usage id -> "user|feature|resource", for calls reserved with a resource. */
  private readonly resources = new Map<string, string>();
  refuse: Extract<Reservation, { ok: false }>["reason"] | null = null;
  private next = 0;

  async reserve(userId: string, feature: AiFeature, globalDailyCap: number, options: ReserveOptions): Promise<Reservation> {
    this.calls.push({
      op: "reserve", userId, feature, globalDailyCap, countsTowardGlobal: options.countsTowardGlobal,
      ...(options.resource ? { resource: options.resource } : {}),
    });
    if (this.refuse) return { ok: false, reason: this.refuse };
    // Like reserve_usage: one pending call per (user, feature, resource), checked before anything else.
    const key = options.resource ? `${userId}|${feature}|${options.resource}` : null;
    if (key && [...this.resources].some(([usage, k]) => k === key && this.rows.get(usage) === "pending")) {
      return { ok: false, reason: "in_progress" };
    }
    const id = `usage-${++this.next}`;
    this.rows.set(id, "pending");
    if (key) this.resources.set(id, key);
    return { ok: true, id, source: "plan" };
  }

  async complete(id: string, meta: CompletionMeta) {
    this.calls.push({ op: "complete", id, meta });
    if (this.rows.get(id) !== "pending") return false;
    this.rows.set(id, "succeeded");
    return true;
  }

  async refund(id: string, errorCode: string) {
    this.calls.push({ op: "refund", id, errorCode });
    if (this.rows.get(id) !== "pending") return false;
    this.rows.set(id, "refunded");
    return true;
  }

  count(op: "reserve" | "complete" | "refund") {
    return this.calls.filter((c) => c.op === op).length;
  }
}
