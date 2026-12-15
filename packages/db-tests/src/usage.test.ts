import { afterAll, describe, expect, it } from "vitest";
import {
  admin,
  CONSENT,
  createUser,
  credits,
  deleteCreatedUsers,
  reserve,
  seedUsage,
  setCredits,
} from "./local";

/**
 * Quotas, refunds, India-time periods and permissions (migration
 * 20261203062740_ai_plans_and_usage.sql). Each test uses its own far-future
 * day via reserve_usage's p_now, so global counts never collide across tests.
 * Free plan: 5 tailorings / 5 analyses / 3 cover letters / 3 imports per month,
 * 20 chat messages and 50 AI calls per day.
 */

afterAll(deleteCreatedUsers);

describe("reserve_usage: quotas", () => {
  it("two simultaneous reservations with 1 left: exactly one succeeds (10 rounds)", async () => {
    for (let round = 0; round < 10; round++) {
      const user = await createUser();
      const at = `2031-01-${String(10 + round).padStart(2, "0")}T06:00:00Z`;
      await seedUsage(user.id, "tailoring", 4, at);

      const results = await Promise.all([reserve(user.id, "tailoring", at), reserve(user.id, "tailoring", at)]);
      expect(results.filter((r) => r.ok)).toHaveLength(1);
      expect(results.filter((r) => !r.ok).map((r) => (r.ok ? "" : r.reason))).toEqual(["quota_exhausted"]);
    }
  });

  it("plan quota first, then top-up credits; credits never go below 0 under concurrency", async () => {
    const user = await createUser();
    const at = "2031-02-10T06:00:00Z";
    await seedUsage(user.id, "analysis", 5, at); // monthly quota used up
    await setCredits(user.id, 1);

    const results = await Promise.all([reserve(user.id, "analysis", at), reserve(user.id, "analysis", at)]);
    const ok = results.filter((r) => r.ok);
    expect(ok).toHaveLength(1);
    expect(ok[0]).toMatchObject({ source: "topup" });
    expect(results.find((r) => !r.ok)).toMatchObject({ reason: "quota_exhausted" });
    expect(await credits(user.id)).toBe(0);
  });

  it("uses the plan before top-up credits", async () => {
    const user = await createUser();
    await setCredits(user.id, 3);
    const r = await reserve(user.id, "import", "2031-02-11T06:00:00Z");
    expect(r).toMatchObject({ ok: true, source: "plan" });
    expect(await credits(user.id)).toBe(3);
  });

  it("chat has a daily limit and never uses top-up credits", async () => {
    const user = await createUser();
    const at = "2031-02-12T06:00:00Z";
    await setCredits(user.id, 5);
    await seedUsage(user.id, "chat", 20, at);
    expect(await reserve(user.id, "chat", at)).toMatchObject({ ok: false, reason: "daily_limit" });
    expect(await credits(user.id)).toBe(5);
  });

  it("per-user daily cap across features", async () => {
    const user = await createUser();
    const at = "2031-02-13T06:00:00Z";
    await seedUsage(user.id, "health_check", 50, at, "succeeded", "unmetered");
    expect(await reserve(user.id, "tailoring", at)).toMatchObject({ ok: false, reason: "user_daily_cap" });
  });

  it.each(["import", "analysis", "tailoring", "job_match"] as const)(
    "%s rejects missing, old and future consent and accepts the current version",
    async (feature) => {
      const user = await createUser({ consent: false });
      const at = "2031-02-15T06:00:00Z";
      expect(await reserve(user.id, feature, at)).toEqual({ ok: false, reason: "consent_required" });
      for (const version of ["2026-12-03", "2099-01-01"]) {
        const { error } = await user.client.rpc("record_consent", { p_version: version });
        expect(error).toBeNull();
        expect(await reserve(user.id, feature, at)).toEqual({ ok: false, reason: "consent_required" });
      }
      const rows = await admin.from("ai_usage").select("id").eq("user_id", user.id);
      expect(rows.error).toBeNull();
      expect(rows.data).toEqual([]);
      const { error } = await user.client.rpc("record_consent", { p_version: CONSENT });
      expect(error).toBeNull();
      expect(await reserve(user.id, feature, at)).toMatchObject({ ok: true });
    },
  );

  it("requires consent", async () => {
    const user = await createUser({ consent: false });
    expect(await reserve(user.id, "health_check", "2031-02-14T06:00:00Z")).toEqual({
      ok: false,
      reason: "consent_required",
    });
  });

  it("refused reservations write nothing", async () => {
    const user = await createUser();
    const at = "2031-02-15T06:00:00Z";
    await seedUsage(user.id, "cover_letter", 3, at);
    await reserve(user.id, "cover_letter", at);
    const { count } = await admin
      .from("ai_usage")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id);
    expect(count).toBe(3);
  });
});

describe("reserve_usage: global daily cap", () => {
  it("stops every user once the day's global total is reached", async () => {
    const [a, b, c] = [await createUser(), await createUser(), await createUser()];
    const at = "2031-03-20T06:00:00Z";
    await seedUsage(a.id, "health_check", 1, at, "succeeded", "unmetered");
    await seedUsage(b.id, "health_check", 1, at, "succeeded", "unmetered");
    expect(await reserve(c.id, "tailoring", at, 3)).toMatchObject({ ok: true });
    expect(await reserve(c.id, "tailoring", at, 3)).toMatchObject({ ok: false, reason: "global_cap" });
  });

  it("a cap of 0 (or missing) means no AI", async () => {
    const user = await createUser();
    expect(await reserve(user.id, "health_check", "2031-03-21T06:00:00Z", 0)).toMatchObject({
      ok: false,
      reason: "global_cap",
    });
  });
});

describe("India-time periods", () => {
  it("ist_month_start and ist_day switch at 18:30 UTC (India midnight)", async () => {
    const check = async (fn: "ist_day" | "ist_month_start", ts: string) => {
      const { data, error } = await admin.rpc(fn, { ts });
      if (error) throw error;
      return data;
    };
    expect(await check("ist_day", "2031-01-31T18:29:59Z")).toBe("2031-01-31");
    expect(await check("ist_day", "2031-01-31T18:30:00Z")).toBe("2031-02-01");
    expect(await check("ist_month_start", "2031-01-31T18:29:59Z")).toBe("2031-01-01");
    expect(await check("ist_month_start", "2031-01-31T18:30:00Z")).toBe("2031-02-01");
  });

  it("the monthly quota resets at India midnight on the 1st", async () => {
    const user = await createUser();
    await seedUsage(user.id, "tailoring", 5, "2031-04-15T06:00:00Z");
    expect(await reserve(user.id, "tailoring", "2031-04-30T18:29:59Z")).toMatchObject({
      ok: false,
      reason: "quota_exhausted",
    });
    expect(await reserve(user.id, "tailoring", "2031-04-30T18:30:00Z")).toMatchObject({ ok: true, source: "plan" });
  });

  it("the daily chat limit resets at India midnight", async () => {
    const user = await createUser();
    await seedUsage(user.id, "chat", 20, "2031-05-10T10:00:00Z");
    expect(await reserve(user.id, "chat", "2031-05-10T18:29:59Z")).toMatchObject({ ok: false, reason: "daily_limit" });
    expect(await reserve(user.id, "chat", "2031-05-10T18:30:00Z")).toMatchObject({ ok: true });
  });
});

describe("complete_usage and refund_usage", () => {
  it.each(["analysis", "job_match"] as const)("%s refunds only monthly quota after a failed save", async (feature) => {
    const user = await createUser();
    const at = "2032-03-11T09:00:00Z";
    const analysis = feature === "analysis";
    await seedUsage(user.id, feature, analysis ? 4 : 9, at, "succeeded", analysis ? "plan" : "unmetered");
    const r = await reserve(user.id, feature, at);
    if (!r.ok) throw new Error(r.reason);
    const full = { ok: false, reason: analysis ? "quota_exhausted" : "hourly_limit" };
    expect(await reserve(user.id, feature, at)).toEqual(full);
    const refund = () => admin.rpc("refund_usage", { p_id: r.id, p_error: "save_failed" });
    expect((await refund()).data).toBe(true);
    expect((await refund()).data).toBe(false);
    if (analysis) expect(await reserve(user.id, feature, at)).toMatchObject({ ok: true });
    expect(await reserve(user.id, feature, at)).toEqual(full);
  });

  it("a save_failed refund still fills the user and global daily caps", async () => {
    const user = await createUser();
    const other = await createUser();
    const at = "2032-03-12T09:00:00Z";
    await seedUsage(user.id, "health_check", 49, at, "succeeded", "unmetered");
    const r = await reserve(user.id, "analysis", at, 50);
    if (!r.ok) throw new Error(r.reason);
    expect((await admin.rpc("refund_usage", { p_id: r.id, p_error: "save_failed" })).data).toBe(true);
    expect(await reserve(user.id, "analysis", at)).toEqual({ ok: false, reason: "user_daily_cap" });
    expect(await reserve(other.id, "analysis", at, 50)).toEqual({ ok: false, reason: "global_cap" });
  });

  it("a refund works only once and gives a top-up credit back once", async () => {
    const user = await createUser();
    const at = "2031-06-10T06:00:00Z";
    await seedUsage(user.id, "analysis", 5, at);
    await setCredits(user.id, 1);
    const r = await reserve(user.id, "analysis", at);
    if (!r.ok) throw new Error(r.reason);
    expect(r.source).toBe("topup");
    expect(await credits(user.id)).toBe(0);

    const refund = () => admin.rpc("refund_usage", { p_id: r.id, p_error: "invalid_output" });
    const [first, second] = await Promise.all([refund(), refund()]);
    expect([first.data, second.data].sort()).toEqual([false, true]);
    expect((await refund()).data).toBe(false);
    expect(await credits(user.id)).toBe(1);

    const { data: row } = await admin.from("ai_usage").select("status, error").eq("id", r.id).single();
    expect(row).toEqual({ status: "refunded", error: "invalid_output" });
  });

  it("a refunded reservation no longer counts toward the quota", async () => {
    const user = await createUser();
    const at = "2031-06-11T06:00:00Z";
    await seedUsage(user.id, "import", 2, at);
    const r = await reserve(user.id, "import", at);
    if (!r.ok) throw new Error(r.reason);
    await admin.rpc("refund_usage", { p_id: r.id, p_error: "provider_unavailable" });
    expect(await reserve(user.id, "import", at)).toMatchObject({ ok: true, source: "plan" });
  });

  it("complete_usage settles once; a completed row can't be refunded", async () => {
    const user = await createUser();
    const r = await reserve(user.id, "health_check", "2031-06-12T06:00:00Z");
    if (!r.ok) throw new Error(r.reason);
    const complete = () =>
      admin.rpc("complete_usage", {
        p_id: r.id,
        p_provider: "groq",
        p_model: "test-model",
        p_input_tokens: 12,
        p_output_tokens: 5,
        p_latency_ms: 300,
      });
    expect((await complete()).data).toBe(true);
    expect((await complete()).data).toBe(false);
    expect((await admin.rpc("refund_usage", { p_id: r.id, p_error: "late" })).data).toBe(false);
  });

  it("abandoned pending rows stop counting after 15 minutes and become failed", async () => {
    const user = await createUser();
    await setCredits(user.id, 0);
    await seedUsage(user.id, "cover_letter", 3, "2031-07-10T06:00:00Z", "pending");
    expect(await reserve(user.id, "cover_letter", "2031-07-10T06:14:00Z")).toMatchObject({
      ok: false,
      reason: "quota_exhausted",
    });
    expect(await reserve(user.id, "cover_letter", "2031-07-10T06:16:00Z")).toMatchObject({ ok: true });
    const { data } = await admin.from("ai_usage").select("status").eq("user_id", user.id).eq("status", "failed");
    expect(data).toHaveLength(3);
  });
});

describe("permissions for signed-in users", () => {
  it("can't call the server-only functions", async () => {
    const user = await createUser();
    const reserveRes = await user.client.rpc("reserve_usage", {
      p_user: user.id,
      p_feature: "tailoring",
      p_global_daily_cap: 100,
    });
    expect(reserveRes.error).not.toBeNull();

    const completeRes = await user.client.rpc("complete_usage", {
      p_id: crypto.randomUUID(),
      p_provider: "x",
      p_model: "x",
      p_input_tokens: 0,
      p_output_tokens: 0,
      p_latency_ms: 0,
    });
    expect(completeRes.error).not.toBeNull();

    const refundRes = await user.client.rpc("refund_usage", { p_id: crypto.randomUUID(), p_error: "x" });
    expect(refundRes.error).not.toBeNull();

    const { count } = await admin.from("ai_usage").select("id", { count: "exact", head: true }).eq("user_id", user.id);
    expect(count).toBe(0);
  });

  it("can't change credits, plan or consent on their profile", async () => {
    const user = await createUser();
    for (const patch of [
      { credits: 999 },
      { plan_id: "free" },
      { consent_version: "2099-01-01" },
      { consented_at: new Date().toISOString() },
    ]) {
      const { error } = await user.client.from("profiles").update(patch).eq("id", user.id);
      expect(error, JSON.stringify(patch)).not.toBeNull();
    }
    expect(await credits(user.id)).toBe(0);
    // Their own editable columns still work.
    const { error } = await user.client.from("profiles").update({ college: "VIT Vellore" }).eq("id", user.id);
    expect(error).toBeNull();
  });

  it("can't insert, update or delete ai_usage rows", async () => {
    const user = await createUser();
    await seedUsage(user.id, "tailoring", 1, "2031-08-10T06:00:00Z");

    const insert = await user.client.from("ai_usage").insert({
      user_id: user.id,
      feature: "tailoring",
      source: "plan",
      period_month: "2031-08-01",
      period_day: "2031-08-10",
      status: "refunded",
    });
    expect(insert.error).not.toBeNull();

    const update = await user.client.from("ai_usage").update({ status: "refunded" }).eq("user_id", user.id);
    expect(update.error).not.toBeNull();

    const del = await user.client.from("ai_usage").delete().eq("user_id", user.id);
    expect(del.error).not.toBeNull();

    const { data } = await admin.from("ai_usage").select("status").eq("user_id", user.id);
    expect(data).toEqual([{ status: "succeeded" }]);
  });

  it("can read only their own usage", async () => {
    const [a, b] = [await createUser(), await createUser()];
    await seedUsage(a.id, "analysis", 2, "2031-08-11T06:00:00Z");
    await seedUsage(b.id, "analysis", 1, "2031-08-11T06:00:00Z");
    const { data, error } = await a.client.from("ai_usage").select("user_id");
    expect(error).toBeNull();
    expect(data).toHaveLength(2);
    expect(data!.every((r) => r.user_id === a.id)).toBe(true);
  });

  it("get_my_usage returns the caller's usage for the current India month and day", async () => {
    const user = await createUser();
    const at = "2031-09-15T06:00:00Z";
    await seedUsage(user.id, "tailoring", 2, at);
    await seedUsage(user.id, "chat", 4, at);
    await seedUsage(user.id, "analysis", 1, at, "refunded");
    const { data, error } = await user.client.rpc("get_my_usage", { p_now: at });
    expect(error).toBeNull();
    expect(data).toMatchObject({
      planId: "free",
      credits: 0,
      periodMonth: "2031-09-01",
      nextMonthlyReset: "2031-10-01",
      monthly: {
        tailoring: { used: 2, limit: 5 },
        analysis: { used: 0, limit: 5 },
        cover_letter: { used: 0, limit: 3 },
        import: { used: 0, limit: 3 },
      },
      chat: { used: 4, limit: 20 },
    });
  });

  it("record_consent updates only the caller's own profile", async () => {
    const [a, b] = [await createUser({ consent: false }), await createUser({ consent: false })];
    const { error } = await a.client.rpc("record_consent", { p_version: CONSENT });
    expect(error).toBeNull();
    const { data } = await admin
      .from("profiles")
      .select("id, consent_version, consented_at")
      .in("id", [a.id, b.id]);
    const byId = Object.fromEntries((data ?? []).map((p) => [p.id, p]));
    expect(byId[a.id]).toMatchObject({ consent_version: CONSENT });
    expect(byId[a.id]!.consented_at).not.toBeNull();
    expect(byId[b.id]).toMatchObject({ consent_version: null, consented_at: null });

    const bad = await a.client.rpc("record_consent", { p_version: "yes please" });
    expect(bad.error).not.toBeNull();
  });

  it("anonymous visitors can't read plans, usage or call get_my_usage for data", async () => {
    const { createClient } = await import("@supabase/supabase-js");
    const { stack } = await import("./local");
    const anon = createClient(stack.url, stack.publishableKey, { auth: { persistSession: false } });
    const usage = await anon.from("ai_usage").select("id");
    expect(usage.error ?? (usage.data?.length === 0 ? null : "leak")).not.toBe("leak");
    const plans = await anon.from("plans").select("id");
    expect(plans.error).not.toBeNull();
    const mine = await anon.rpc("get_my_usage");
    expect(mine.error).not.toBeNull();
  });
});

describe("sign-up trigger", () => {
  it("records consent from sign-up metadata and starts new users with 0 top-up credits", async () => {
    const user = await createUser();
    const { data } = await admin
      .from("profiles")
      .select("credits, plan_id, consent_version, consented_at")
      .eq("id", user.id)
      .single();
    expect(data).toMatchObject({ credits: 0, plan_id: "free", consent_version: CONSENT });
    expect(data!.consented_at).not.toBeNull();
  });
});

describe("settle_review_save", () => {
  it("refuses to settle a receipt older than 24 hours", async () => {
    const user = await createUser();
    const at = new Date(Date.now() - 25 * 3600_000).toISOString();
    await seedUsage(user.id, "import", 1, at, "succeeded", "topup");
    const { data } = await admin.from("ai_usage").select("id").eq("user_id", user.id).single();
    if (!data) throw new Error("Missing receipt");
    for (const saved of [false, true]) {
      expect((await admin.rpc("settle_review_save", {
        p_user: user.id, p_feature: "import", p_id: data.id, p_saved: saved,
      })).data).toBe(false);
    }
    expect(await credits(user.id)).toBe(0);
    expect((await admin.from("ai_usage").select("status, review_closed").eq("id", data.id).single()).data)
      .toEqual({ status: "succeeded", review_closed: false });
  });

  it.each(["import", "tailoring"] as const)("restores a %s plan slot on failure and closes a successful receipt against replay", async (feature) => {
    const user = await createUser();
    const at = "2032-03-10T09:00:00Z";
    await seedUsage(user.id, feature, feature === "import" ? 2 : 4, at);
    for (const saved of [false, true]) {
      const r = await reserve(user.id, feature, at);
      if (!r.ok) throw new Error(r.reason);
      expect((await admin.rpc("complete_usage", {
        p_id: r.id, p_provider: "fake", p_model: "fake", p_input_tokens: 1, p_output_tokens: 1, p_latency_ms: 1,
      })).data).toBe(true);
      const args = { p_user: user.id, p_feature: feature, p_id: r.id, p_saved: saved };
      expect((await admin.rpc("settle_review_save", args)).data).toBe(true);
      expect((await admin.rpc("settle_review_save", { ...args, p_saved: false })).data).toBe(false);
      const row = await admin.from("ai_usage").select("status, error, review_closed").eq("id", r.id).single();
      expect(row.data).toEqual({
        status: saved ? "succeeded" : "refunded",
        error: saved ? null : "save_failed",
        review_closed: true,
      });
    }
    expect(await reserve(user.id, feature, at)).toMatchObject({ reason: "quota_exhausted" });
  });

  it.each(["import", "tailoring"] as const)("restores a %s top-up only once and only for its owner and feature", async (feature) => {
    const user = await createUser();
    const other = await createUser();
    const at = "2032-03-09T09:00:00Z";
    await seedUsage(user.id, feature, feature === "import" ? 3 : 5, at);
    await setCredits(user.id, 1);
    const r = await reserve(user.id, feature, at);
    if (!r.ok) throw new Error(r.reason);
    expect(r.source).toBe("topup");
    const args = { p_user: user.id, p_feature: feature, p_id: r.id, p_saved: false };
    expect((await user.client.rpc("settle_review_save", args)).error).not.toBeNull();
    expect((await admin.rpc("settle_review_save", args)).data).toBe(false);
    expect((await admin.rpc("complete_usage", {
      p_id: r.id, p_provider: "fake", p_model: "fake", p_input_tokens: 1, p_output_tokens: 1, p_latency_ms: 1,
    })).data).toBe(true);
    expect((await admin.rpc("settle_review_save", { ...args, p_user: other.id })).data).toBe(false);
    expect((await admin.rpc("settle_review_save", { ...args, p_feature: feature === "import" ? "tailoring" : "import" })).data).toBe(false);
    expect(await credits(user.id)).toBe(0);
    const settle = () => admin.rpc("settle_review_save", args);
    const results = await Promise.all([settle(), settle()]);
    expect(results.map((r) => r.data).sort()).toEqual([false, true]);
    expect(await credits(user.id)).toBe(1);
  });
});
