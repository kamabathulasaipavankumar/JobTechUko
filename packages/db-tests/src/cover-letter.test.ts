import { randomUUID } from "node:crypto";
import { coverLetterResourceId } from "@jobtechuko/shared";
import { afterAll, describe, expect, it } from "vitest";
import { admin, adminUntyped, createUser, credits, deleteCreatedUsers, reserve, seedUsage, setCredits } from "./local";

afterAll(deleteCreatedUsers);

const past = "2000-01-01T00:00:00.000Z";
const metadata = { v: 1, jobId: randomUUID(), source: "ai", createdAt: "2033-01-01T00:00:00.000Z", editedAt: null };
const letter = { ...metadata, paragraphs: ["Opening", "Experience", "Close"] };
const email = { ...metadata, subject: "Application", body: "Message", to: null, includePhone: true };

// Keep the signed-in user's RLS context while awaiting type regeneration after owner apply.
async function setup() {
  const owner = await createUser();
  const client = owner.client as unknown as typeof adminUntyped;
  const { data, error } = await client.from("resumes").insert({
    user_id: owner.id, title: "Letter test",
    data: { schemaVersion: 2, personal: { fullName: "Db Test", email: owner.email, links: [] } },
  }).select("id").single();
  if (error) throw error;
  const id = data.id as string;
  await adminUntyped.from("resumes").update({ updated_at: past }).eq("id", id).throwOnError();
  const check = async (cover_letter: unknown, application_email: unknown) => {
    const { data: row } = await client.from("resumes").select("cover_letter, application_email, updated_at")
      .eq("id", id).single().throwOnError();
    expect({ ...row, updated_at: new Date(row.updated_at).toISOString() }).toEqual({ cover_letter, application_email, updated_at: past });
  };
  return { id, check, write: (patch: Record<string, unknown>) => client.from("resumes").update(patch).eq("id", id) };
}

describe("resumes.cover_letter metadata", () => {
  it("writes and clears either or both drafts independently without changing updated_at", async () => {
    const { check, write } = await setup();
    await check(null, null);
    await write({ cover_letter: letter }).throwOnError();
    await check(letter, null);
    await write({ application_email: email }).throwOnError();
    await check(letter, email);
    await write({ cover_letter: null }).throwOnError();
    await check(null, email);
    const edited = { ...email, subject: "Updated" };
    await write({ cover_letter: letter, application_email: edited }).throwOnError();
    await check(letter, edited);
    await write({ application_email: null }).throwOnError();
    await check(letter, null);
    await write({ application_email: null, cover_letter: null }).throwOnError();
    await check(null, null);
  });

  it("hides the letter from another user and rejects cross-owner writes", async () => {
    const { id, check, write } = await setup();
    await write({ cover_letter: letter }).throwOnError();
    const other = (await createUser()).client as unknown as typeof adminUntyped;
    const read = await other.from("resumes").select("cover_letter").eq("id", id).throwOnError();
    expect(read.data).toEqual([]);
    const update = await other.from("resumes").update({ cover_letter: null }).eq("id", id).select("id").throwOnError();
    expect(update.data).toEqual([]);
    await check(letter, null);
  });

  it("rejects malformed objects and counts UTF-8 bytes at the 16 KiB boundary", async () => {
    const { check, write } = await setup();
    const body = "x".repeat(16384 - '{"v": 1, "body": ""}'.length);
    const limit = { v: 1, body };
    await write({ cover_letter: limit }).throwOnError();
    await check(limit, null);
    for (const value of [[], "text", {}, { v: null }, { v: "1" }, { v: true }, { v: 1, body: body + "x" }, { v: 1, body: "字".repeat(5500) }]) {
      const { error } = await write({ cover_letter: value });
      expect(error?.code).toBe("23514");
    }
    await check(limit, null);
  });
});

async function reservations(day: number) {
  const { id } = await createUser();
  const at = `2034-06-${day}T06:00:00Z`;
  const copyId = randomUUID();
  const letterId = await coverLetterResourceId(copyId);
  const request = (resource: string) => reserve(id, "cover_letter", at, undefined, undefined, resource);
  const pending = async () => {
    const { data } = await adminUntyped.from("ai_usage").select("resource_id")
      .eq("user_id", id).eq("feature", "cover_letter").eq("status", "pending").throwOnError();
    return data.map(row => row.resource_id as string).sort();
  };
  return { id, at, copyId, letterId, pending, email: () => request(copyId), letter: () => request(letterId) };
}

const result = (r: Awaited<ReturnType<typeof reserve>>) => r.ok ? r.source : r.reason;

describe("shared AI drafts allowance with distinct email and letter resources", () => {
  it("allows simultaneous email and letter reservations for the same copy", async () => {
    const r = await reservations(10);
    expect((await Promise.all([r.email(), r.letter()])).map(result)).toEqual(["plan", "plan"]);
    expect(await r.pending()).toEqual([r.copyId, r.letterId].sort());
  });

  it("accepts one of two concurrent letters and returns in_progress for the other (10 rounds)", async () => {
    for (let day = 11; day <= 20; day++) {
      const r = await reservations(day);
      expect((await Promise.all([r.letter(), r.letter()])).map(result).sort()).toEqual(["in_progress", "plan"]);
      expect(await r.pending()).toEqual([r.letterId]);
    }
  });

  it("spends the last monthly use once across email and letter", async () => {
    const r = await reservations(21);
    await seedUsage(r.id, "cover_letter", 2, r.at);
    const pair = await Promise.all([r.email(), r.letter()]);
    expect(pair.map(result).sort()).toEqual(["plan", "quota_exhausted"]);
    expect(await r.pending()).toEqual([pair[0].ok ? r.copyId : r.letterId]);
  });

  it("debits two top-ups for email and letter together, with no duplicate letter debit", async () => {
    const r = await reservations(22);
    await seedUsage(r.id, "cover_letter", 3, r.at);
    await setCredits(r.id, 3);
    const results = await Promise.all([r.email(), r.letter(), r.letter()]);
    expect(results.map(result).sort()).toEqual(["in_progress", "topup", "topup"]);
    expect(await credits(r.id)).toBe(1);
    expect(await r.pending()).toEqual([r.copyId, r.letterId].sort());
  });

  it("refunds a cancelled letter, releases its resource and lets the user retry", async () => {
    const r = await reservations(23);
    await seedUsage(r.id, "cover_letter", 3, r.at);
    await setCredits(r.id, 1);
    const first = await r.letter();
    if (!first.ok) throw new Error(first.reason);
    expect(await credits(r.id)).toBe(0);
    await admin.rpc("refund_usage", { p_id: first.id, p_error: "cancelled" }).throwOnError();
    expect(await credits(r.id)).toBe(1);
    expect(await r.pending()).toEqual([]);
    expect(await r.letter()).toMatchObject({ ok: true, source: "topup" });
    expect(await credits(r.id)).toBe(0);
    expect(await r.pending()).toEqual([r.letterId]);
  });
});
