import { afterAll, describe, expect, it } from "vitest";
import { admin, createUser, deleteCreatedUsers, istDay, istMonthStart, reserve, seedUsage } from "./local";

/**
 * Migration 20261204105201_cancel_counts_daily.sql: a call the user cancelled
 * (refunded with error 'cancelled') costs no monthly quota, but counts toward
 * the per-user daily safety cap, so start/cancel loops are bounded. Other
 * refunds count nowhere. Free plan: 5 analyses a month, 50 AI calls a day.
 * Each test uses its own far-future day via p_now.
 */

afterAll(deleteCreatedUsers);

/** Refunded rows with an error code, inserted directly (as refund_usage leaves them). */
async function seedRefunded(userId: string, count: number, at: string, error: string, countsTowardGlobal = true) {
  const rows = Array.from({ length: count }, () => ({
    user_id: userId,
    feature: "analysis" as const,
    status: "refunded" as const,
    source: "plan" as const,
    error,
    period_month: istMonthStart(at),
    period_day: istDay(at),
    created_at: at,
    counts_toward_global: countsTowardGlobal,
  }));
  const { error: insertError } = await admin.from("ai_usage").insert(rows);
  if (insertError) throw insertError;
}

async function reserveAndCancel(userId: string, at: string) {
  const r = await reserve(userId, "analysis", at);
  if (!r.ok) throw new Error(r.reason);
  const { data, error } = await admin.rpc("refund_usage", { p_id: r.id, p_error: "cancelled" });
  if (error) throw error;
  expect(data).toBe(true);
}

describe("cancelled calls: daily cap yes, monthly quota no", () => {
  it("cancelling doesn't use the monthly quota", async () => {
    const user = await createUser();
    const at = "2032-01-10T06:00:00Z";
    await seedUsage(user.id, "analysis", 4, at); // 1 of 5 left
    for (let i = 0; i < 3; i++) await reserveAndCancel(user.id, at);
    expect(await reserve(user.id, "analysis", at)).toMatchObject({ ok: true, source: "plan" });
  });

  it("cancelled calls fill the per-user daily cap", async () => {
    const user = await createUser();
    const at = "2032-01-11T06:00:00Z";
    await seedRefunded(user.id, 49, at, "cancelled");
    await reserveAndCancel(user.id, at); // the 50th, through the real functions
    expect(await reserve(user.id, "tailoring", at)).toMatchObject({ ok: false, reason: "user_daily_cap" });
  });

  it("the cap counts only today's cancellations (India day)", async () => {
    const user = await createUser();
    await seedRefunded(user.id, 50, "2032-01-12T06:00:00Z", "cancelled");
    // 18:30 UTC is India midnight: the next India day starts fresh.
    expect(await reserve(user.id, "analysis", "2032-01-12T18:30:00Z")).toMatchObject({ ok: true });
  });

  it("other refunds (our failures) don't count toward the daily cap", async () => {
    const user = await createUser();
    const at = "2032-01-13T06:00:00Z";
    await seedRefunded(user.id, 25, at, "provider_unavailable");
    await seedRefunded(user.id, 25, at, "invalid_output");
    expect(await reserve(user.id, "analysis", at)).toMatchObject({ ok: true, source: "plan" });
  });

  it("cancelled calls don't count toward the global daily cap", async () => {
    const [other, user] = [await createUser(), await createUser()];
    const at = "2032-01-14T06:00:00Z";
    await seedRefunded(other.id, 3, at, "cancelled");
    expect(await reserve(user.id, "analysis", at, 1)).toMatchObject({ ok: true });
  });
});
