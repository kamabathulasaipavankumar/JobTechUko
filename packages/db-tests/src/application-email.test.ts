import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { admin, adminUntyped, createUser, credits, deleteCreatedUsers, reserve, seedUsage, setCredits } from "./local";

/**
 * Migration 20261217063544_application_email.sql (docs/application-email.md, Phase 2):
 * - resumes.application_email: metadata (shape and size checks, RLS, never bumps updated_at)
 * - ai_usage.resource_id + reserve_usage(p_resource): one pending call per
 *   (user, feature, resource), refused as in_progress before any credit change
 * Each test uses its own far-future day via p_now. Free plan: 3 cover letters a month.
 */

afterAll(deleteCreatedUsers);

type Client = typeof adminUntyped;
const PAST = "2000-01-01T00:00:00+00:00";
const minimalResume = (email: string) => ({ schemaVersion: 2, personal: { fullName: "Db Test", email, links: [] } });
const draft = {
  v: 1,
  jobId: randomUUID(),
  to: "careers@example-systems.example",
  subject: "Application for Backend Developer - Db Test",
  body: "Dear Hiring Manager,\n\nI am applying for the Backend Developer role.",
  includePhone: true,
  source: "template",
  templateReason: "chosen",
  createdAt: "2031-01-01T00:00:00.000Z",
  editedAt: null,
};

async function setupResume() {
  const user = await createUser();
  const client = user.client as unknown as Client;
  const { data, error } = await client
    .from("resumes")
    .insert({ user_id: user.id, title: "Email test", data: minimalResume(user.email) })
    .select("id")
    .single();
  if (error) throw error;
  const id = data.id as string;
  await adminUntyped.from("resumes").update({ updated_at: PAST }).eq("id", id);
  const row = async () => {
    const { data: r } = await adminUntyped.from("resumes").select("application_email, updated_at").eq("id", id).single();
    return { ...r, updated_at: new Date(r!.updated_at).toISOString() };
  };
  return { user, client, id, row };
}

/** The pending rows for one resource. */
async function pending(userId: string, resource: string) {
  const { data, error } = await adminUntyped
    .from("ai_usage")
    .select("id, source, status")
    .eq("user_id", userId)
    .eq("resource_id", resource)
    .eq("status", "pending");
  if (error) throw error;
  return data as { id: string; source: string; status: string }[];
}

const reason = (r: Awaited<ReturnType<typeof reserve>>) => (r.ok ? "ok" : r.reason);

describe("resumes.application_email", () => {
  it("the owner can write and clear it, and it doesn't bump updated_at", async () => {
    const { client, id, row } = await setupResume();
    expect(await row()).toEqual({ application_email: null, updated_at: new Date(PAST).toISOString() });
    expect((await client.from("resumes").update({ application_email: draft }).eq("id", id)).error).toBeNull();
    expect(await row()).toEqual({ application_email: draft, updated_at: new Date(PAST).toISOString() });
    expect((await client.from("resumes").update({ application_email: null }).eq("id", id)).error).toBeNull();
    expect((await row()).application_email).toBeNull();
  });

  it("another user can't read or write it (RLS)", async () => {
    const { client, id, row } = await setupResume();
    await client.from("resumes").update({ application_email: draft }).eq("id", id);
    const other = (await createUser()).client as unknown as Client;
    expect((await other.from("resumes").select("application_email").eq("id", id)).data ?? []).toHaveLength(0);
    const { data: written } = await other.from("resumes").update({ application_email: { ...draft, to: "attacker@evil.example" } }).eq("id", id).select("id");
    expect(written ?? []).toHaveLength(0);
    expect((await row()).application_email).toEqual(draft);
  });

  it.each([
    ["an array", ["not", "an", "object"]],
    ["a string", "hello"],
    ["no version", { ...draft, v: undefined }],
    ["a text version", { ...draft, v: "1" }],
    ["over 8 KB", { ...draft, body: "x".repeat(8200) }],
  ])("refuses %s", async (_label, value) => {
    const { client, id, row } = await setupResume();
    const { error } = await client.from("resumes").update({ application_email: value }).eq("id", id);
    expect(error?.code).toBe("23514"); // check_violation
    expect((await row()).application_email).toBeNull();
  });
});

describe("reserve_usage: one call at a time per resource", () => {
  it("two concurrent calls for one copy: one ok, one in_progress, one row (10 rounds)", async () => {
    for (let round = 0; round < 10; round++) {
      const user = await createUser();
      const copy = randomUUID();
      const at = `2032-01-${String(10 + round).padStart(2, "0")}T06:00:00Z`;
      const results = await Promise.all([
        reserve(user.id, "cover_letter", at, undefined, undefined, copy),
        reserve(user.id, "cover_letter", at, undefined, undefined, copy),
      ]);
      expect(results.map(reason).sort()).toEqual(["in_progress", "ok"]);
      expect(await pending(user.id, copy)).toHaveLength(1);
    }
  });

  it("a top-up user: one ok, one in_progress, exactly one credit used", async () => {
    const user = await createUser();
    const copy = randomUUID();
    const at = "2032-02-10T06:00:00Z";
    await seedUsage(user.id, "cover_letter", 3, at); // the monthly allowance is used up
    await setCredits(user.id, 2);
    const results = await Promise.all([
      reserve(user.id, "cover_letter", at, undefined, undefined, copy),
      reserve(user.id, "cover_letter", at, undefined, undefined, copy),
    ]);
    expect(results.map(reason).sort()).toEqual(["in_progress", "ok"]);
    expect(results.find((r) => r.ok)).toMatchObject({ source: "topup" });
    expect(await credits(user.id)).toBe(1);
    expect(await pending(user.id, copy)).toEqual([expect.objectContaining({ source: "topup" })]);
  });

  it("in_progress comes before the quota check and changes nothing", async () => {
    const user = await createUser();
    const copy = randomUUID();
    const at = "2032-02-11T06:00:00Z";
    await seedUsage(user.id, "cover_letter", 2, at);
    await setCredits(user.id, 1);
    expect(await reserve(user.id, "cover_letter", at, undefined, undefined, copy)).toMatchObject({ ok: true, source: "plan" });
    // Allowance now used up: still "in_progress" (the real reason), and no credit moves.
    expect(await reserve(user.id, "cover_letter", at, undefined, undefined, copy)).toEqual({ ok: false, reason: "in_progress" });
    expect(await credits(user.id)).toBe(1);
    const { count } = await admin.from("ai_usage").select("id", { count: "exact", head: true }).eq("user_id", user.id);
    expect(count).toBe(3);
  });

  it("the copy is free again after the call completes, is refunded or is cancelled", async () => {
    const user = await createUser();
    const copy = randomUUID();
    const at = "2032-03-10T06:00:00Z";
    const first = await reserve(user.id, "cover_letter", at, undefined, undefined, copy);
    if (!first.ok) throw new Error(first.reason);
    await adminUntyped.rpc("complete_usage", { p_id: first.id, p_provider: "fake", p_model: "main", p_input_tokens: 0, p_output_tokens: 0, p_latency_ms: 1 });
    const second = await reserve(user.id, "cover_letter", at, undefined, undefined, copy);
    if (!second.ok) throw new Error(second.reason);
    await admin.rpc("refund_usage", { p_id: second.id, p_error: "provider_error" });
    const third = await reserve(user.id, "cover_letter", at, undefined, undefined, copy);
    if (!third.ok) throw new Error(third.reason);
    await admin.rpc("refund_usage", { p_id: third.id, p_error: "cancelled" });
    expect(await reserve(user.id, "cover_letter", at, undefined, undefined, copy)).toMatchObject({ ok: true });
  });

  it("a call stuck for over 15 minutes frees the copy and returns its top-up credit", async () => {
    const user = await createUser();
    const copy = randomUUID();
    const at = "2032-03-11T06:00:00Z";
    await seedUsage(user.id, "cover_letter", 3, at);
    await setCredits(user.id, 1);
    expect(await reserve(user.id, "cover_letter", at, undefined, undefined, copy)).toMatchObject({ ok: true, source: "topup" });
    expect(await credits(user.id)).toBe(0);
    // 14 minutes later: still running.
    expect(await reserve(user.id, "cover_letter", "2032-03-11T06:14:00Z", undefined, undefined, copy)).toEqual({ ok: false, reason: "in_progress" });
    // 16 minutes later: expired, credit back, and the new call takes it again.
    expect(await reserve(user.id, "cover_letter", "2032-03-11T06:16:00Z", undefined, undefined, copy)).toMatchObject({ ok: true, source: "topup" });
    expect(await credits(user.id)).toBe(0);
    expect(await pending(user.id, copy)).toHaveLength(1);
  });

  it("other copies, other features and calls without a resource aren't blocked", async () => {
    const user = await createUser();
    const copy = randomUUID();
    const at = "2032-04-10T06:00:00Z";
    const results = await Promise.all([
      reserve(user.id, "cover_letter", at, undefined, undefined, copy),
      reserve(user.id, "cover_letter", at, undefined, undefined, randomUUID()),
      reserve(user.id, "tailoring", at, undefined, undefined, copy),
      reserve(user.id, "cover_letter", at),
      reserve(user.id, "analysis", at),
    ]);
    expect(results.map(reason)).toEqual(["ok", "ok", "ok", "ok", "ok"]);
  });

  it("the unique index refuses a second pending row for the same resource (the backstop)", async () => {
    const user = await createUser();
    const copy = randomUUID();
    const at = "2032-04-11T06:00:00Z";
    expect(await reserve(user.id, "cover_letter", at, undefined, undefined, copy)).toMatchObject({ ok: true });
    const { error } = await adminUntyped.from("ai_usage").insert({
      user_id: user.id,
      feature: "cover_letter",
      status: "pending",
      source: "plan",
      period_month: "2032-04-01",
      period_day: "2032-04-11",
      created_at: at,
      resource_id: copy,
    });
    expect(error?.code).toBe("23505"); // unique_violation
  });

  it("signed-in users still can't call it, with or without a resource", async () => {
    const user = await createUser();
    for (const args of [
      { p_user: user.id, p_feature: "cover_letter", p_global_daily_cap: 100 },
      { p_user: user.id, p_feature: "cover_letter", p_global_daily_cap: 100, p_resource: randomUUID() },
    ]) {
      const { error } = await (user.client as unknown as Client).rpc("reserve_usage", args);
      expect(error).not.toBeNull();
    }
    const { count } = await admin.from("ai_usage").select("id", { count: "exact", head: true }).eq("user_id", user.id);
    expect(count).toBe(0);
  });
});
