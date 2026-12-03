import { afterAll, describe, expect, it } from "vitest";
import { admin, adminUntyped, createUser, deleteCreatedUsers, reserve, seedUsage } from "./local";

/**
 * Migration 20261203094018_resume_analysis.sql: analysis columns and ATS score
 * on resumes, the internal plan, calls that don't count toward the global
 * daily cap (fake provider / internal plan), and the dropped-suggestion metric.
 * Each test uses its own far-future day, so global counts never collide.
 */

afterAll(deleteCreatedUsers);

const minimalResume = (email: string) => ({
  schemaVersion: 2,
  personal: { fullName: "Db Test", email, links: [] },
});

async function createResumeRow(user: { id: string; email: string; client: typeof admin }) {
  const { data, error } = await user.client
    .from("resumes")
    .insert({ user_id: user.id, title: "Analysis test", data: minimalResume(user.email) })
    .select("id")
    .single();
  if (error) throw error;
  return data.id;
}

describe("global daily cap: only counting calls count and are limited", () => {
  it("a call with p_counts_toward_global=false (fake provider) is allowed past the cap and isn't counted", async () => {
    const [other, user] = [await createUser(), await createUser()];
    const at = "2032-01-10T06:00:00Z";
    await seedUsage(other.id, "health_check", 1, at, "succeeded", "unmetered"); // counts (default)

    // A normal call is refused: 1 counting row already, cap 1.
    expect(await reserve(user.id, "health_check", at, 1)).toMatchObject({ ok: false, reason: "global_cap" });
    // The fake-provider call goes through, even with the cap reached.
    const fake = await reserve(user.id, "health_check", at, 1, false);
    expect(fake).toMatchObject({ ok: true });

    const { data } = await adminUntyped
      .from("ai_usage")
      .select("counts_toward_global")
      .eq("id", (fake as { id: string }).id)
      .single();
    expect(data).toEqual({ counts_toward_global: false });
  });

  it("non-counting rows don't use up the global cap", async () => {
    const [a, b] = [await createUser(), await createUser()];
    const at = "2032-01-11T06:00:00Z";
    expect(await reserve(a.id, "health_check", at, 1, false)).toMatchObject({ ok: true });
    expect(await reserve(a.id, "health_check", at, 1, false)).toMatchObject({ ok: true });
    // Only non-counting rows today: the first counting call still fits under cap 1.
    expect(await reserve(b.id, "health_check", at, 1)).toMatchObject({ ok: true });
    expect(await reserve(b.id, "health_check", at, 1)).toMatchObject({ ok: false, reason: "global_cap" });
  });

  it("internal-plan users don't count toward (or hit) the global cap, and have high quotas", async () => {
    const [other, tester] = [await createUser(), await createUser()];
    const at = "2032-01-12T06:00:00Z";
    await adminUntyped.from("profiles").update({ plan_id: "internal" }).eq("id", tester.id);
    await seedUsage(other.id, "health_check", 1, at, "succeeded", "unmetered");
    await seedUsage(tester.id, "analysis", 5, at); // Free's monthly limit, not internal's

    const r = await reserve(tester.id, "analysis", at, 1);
    expect(r).toMatchObject({ ok: true, source: "plan" });
    const { data } = await adminUntyped
      .from("ai_usage")
      .select("counts_toward_global")
      .eq("id", (r as { id: string }).id)
      .single();
    expect(data).toEqual({ counts_toward_global: false });
  });

  it("the internal plan exists, doesn't count, and new users still start on free", async () => {
    const { data: plan } = await adminUntyped
      .from("plans")
      .select("id, counts_toward_global, monthly_analyses")
      .eq("id", "internal")
      .single();
    expect(plan).toMatchObject({ counts_toward_global: false, monthly_analyses: 1000 });

    const user = await createUser();
    const { data: profile } = await admin.from("profiles").select("plan_id").eq("id", user.id).single();
    expect(profile).toEqual({ plan_id: "free" });
  });

  it("signed-in users still can't call reserve_usage, or move themselves to the internal plan", async () => {
    const user = await createUser();
    const res = await (user.client as unknown as typeof adminUntyped).rpc("reserve_usage", {
      p_user: user.id,
      p_feature: "analysis",
      p_global_daily_cap: 100,
      p_counts_toward_global: false,
    });
    expect(res.error).not.toBeNull();
    const upd = await (user.client as unknown as typeof adminUntyped)
      .from("profiles")
      .update({ plan_id: "internal" })
      .eq("id", user.id);
    expect(upd.error).not.toBeNull();
  });
});

describe("complete_usage records the dropped-suggestion count", () => {
  it("stores the number (clamped at 0) and still settles once", async () => {
    const user = await createUser();
    const r = await reserve(user.id, "analysis", "2032-02-10T06:00:00Z");
    if (!r.ok) throw new Error(r.reason);
    const complete = (dropped: number | null) =>
      adminUntyped.rpc("complete_usage", {
        p_id: r.id,
        p_provider: "fake",
        p_model: "main",
        p_input_tokens: 0,
        p_output_tokens: 0,
        p_latency_ms: 1,
        p_dropped_suggestions: dropped,
      });
    expect((await complete(3)).data).toBe(true);
    expect((await complete(9)).data).toBe(false);
    const { data } = await adminUntyped.from("ai_usage").select("status, dropped_suggestions").eq("id", r.id).single();
    expect(data).toEqual({ status: "succeeded", dropped_suggestions: 3 });
  });

  it("the old 6-argument call (current app code) still works", async () => {
    const user = await createUser();
    const r = await reserve(user.id, "health_check", "2032-02-11T06:00:00Z");
    if (!r.ok) throw new Error(r.reason);
    const { data } = await admin.rpc("complete_usage", {
      p_id: r.id,
      p_provider: "groq",
      p_model: "m",
      p_input_tokens: 1,
      p_output_tokens: 1,
      p_latency_ms: 1,
    });
    expect(data).toBe(true);
  });
});

describe("resumes: analysis columns and ATS score", () => {
  it("users can store an analysis and score on their own resume", async () => {
    const user = await createUser();
    const id = await createResumeRow(user as never);
    const client = user.client as unknown as typeof adminUntyped;
    const { error } = await client
      .from("resumes")
      .update({ analysis: { summary: "ok", dropped: 0 }, analysis_hash: "abc123", analyzed_at: new Date().toISOString(), ats_score: 72 })
      .eq("id", id);
    expect(error).toBeNull();
    const { data } = await adminUntyped.from("resumes").select("analysis_hash, ats_score").eq("id", id).single();
    expect(data).toEqual({ analysis_hash: "abc123", ats_score: 72 });
  });

  it("can't write another user's analysis (RLS)", async () => {
    const [owner, other] = [await createUser(), await createUser()];
    const id = await createResumeRow(owner as never);
    const { data } = await (other.client as unknown as typeof adminUntyped)
      .from("resumes")
      .update({ analysis_hash: "hacked" })
      .eq("id", id)
      .select("id");
    expect(data ?? []).toHaveLength(0);
    const { data: row } = await adminUntyped.from("resumes").select("analysis_hash").eq("id", id).single();
    expect(row).toEqual({ analysis_hash: null });
  });

  it("enforces the ATS score range and the analysis size cap", async () => {
    const user = await createUser();
    const id = await createResumeRow(user as never);
    const client = user.client as unknown as typeof adminUntyped;
    for (const ats_score of [-1, 101]) {
      const { error } = await client.from("resumes").update({ ats_score }).eq("id", id);
      expect(error, String(ats_score)).not.toBeNull();
    }
    const big = { text: "x".repeat(70_000) };
    expect((await client.from("resumes").update({ analysis: big }).eq("id", id)).error).not.toBeNull();
    expect((await client.from("resumes").update({ analysis: ["not", "an", "object"] }).eq("id", id)).error).not.toBeNull();
  });
});

/** Migration 20261203121325_resumes_updated_at_content_only.sql. */
describe("resumes.updated_at changes only with data, title or template", () => {
  const PAST = "2000-01-01T00:00:00+00:00";

  async function setup() {
    const user = await createUser();
    const id = await createResumeRow(user as never);
    const client = user.client as unknown as typeof adminUntyped;
    // A known old value. Writing only updated_at doesn't fire the trigger, so it sticks.
    const { error } = await adminUntyped.from("resumes").update({ updated_at: PAST }).eq("id", id);
    if (error) throw error;
    const updatedAt = async () => {
      const { data } = await adminUntyped.from("resumes").select("updated_at").eq("id", id).single();
      return new Date(data!.updated_at).toISOString();
    };
    expect(await updatedAt()).toBe(new Date(PAST).toISOString());
    return { id, client, updatedAt, email: user.email };
  }

  it("writing the analysis columns or ats_score leaves it alone", async () => {
    const { id, client, updatedAt } = await setup();
    const { error } = await client
      .from("resumes")
      .update({ analysis: { summary: "ok" }, analysis_hash: "h", analyzed_at: new Date().toISOString(), ats_score: 55 })
      .eq("id", id);
    expect(error).toBeNull();
    expect(await updatedAt()).toBe(new Date(PAST).toISOString());
  });

  it("re-saving identical data (with a new ats_score) leaves it alone", async () => {
    const { id, client, updatedAt, email } = await setup();
    const { error } = await client.from("resumes").update({ data: minimalResume(email), ats_score: 40 }).eq("id", id);
    expect(error).toBeNull();
    expect(await updatedAt()).toBe(new Date(PAST).toISOString());
  });

  it.each([
    ["data", (email: string) => ({ data: { ...minimalResume(email), summary: "Changed" } })],
    ["title", () => ({ title: "Renamed" })],
    ["template_id", () => ({ template_id: "modern" })],
  ])("changing %s bumps it", async (_column, patch) => {
    const { id, client, updatedAt, email } = await setup();
    const { error } = await client.from("resumes").update(patch(email)).eq("id", id);
    expect(error).toBeNull();
    expect(await updatedAt()).not.toBe(new Date(PAST).toISOString());
  });
});
