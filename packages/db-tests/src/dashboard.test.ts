import { afterAll, describe, expect, it } from "vitest";
import { adminUntyped, createUser, deleteCreatedUsers } from "./local";

/**
 * Migration 20261209104048_dashboard_cards_and_page_breaks.sql: resumes.card
 * and resumes.page_breaks (metadata: shape and size checks, RLS, never bump
 * updated_at) and profiles.getting_started_dismissed_at (the one new column
 * users may write on their profile).
 */

afterAll(deleteCreatedUsers);

type Client = typeof adminUntyped;
const PAST = "2000-01-01T00:00:00+00:00";
const minimalResume = (email: string) => ({ schemaVersion: 2, personal: { fullName: "Db Test", email, links: [] } });

async function setup() {
  const user = await createUser();
  const client = user.client as unknown as Client;
  const { data, error } = await client
    .from("resumes")
    .insert({ user_id: user.id, title: "Dashboard test", data: minimalResume(user.email) })
    .select("id")
    .single();
  if (error) throw error;
  const id = data.id as string;
  // A known old value. Writing only updated_at doesn't fire the trigger, so it sticks.
  const { error: pastError } = await adminUntyped.from("resumes").update({ updated_at: PAST }).eq("id", id);
  if (pastError) throw pastError;
  const row = async () => {
    const { data: r } = await adminUntyped.from("resumes").select("card, page_breaks, updated_at").eq("id", id).single();
    return { ...r, updated_at: new Date(r!.updated_at).toISOString() };
  };
  return { user, client, id, row };
}

const card = { v: 1, strength: 42, placeholders: 0 };
const breaks = { key: "3:00abcdef012345", breaks: [14, 31] };

describe("resumes.card and resumes.page_breaks", () => {
  it("users can write both on their own resume, and it doesn't bump updated_at", async () => {
    const { client, id, row } = await setup();
    const { error } = await client.from("resumes").update({ card, page_breaks: breaks }).eq("id", id);
    expect(error).toBeNull();
    expect(await row()).toEqual({ card, page_breaks: breaks, updated_at: new Date(PAST).toISOString() });
  });

  it("a one-page resume stores an empty breaks list", async () => {
    const { client, id, row } = await setup();
    const onePage = { key: "3:00abcdef012345", breaks: [] };
    expect((await client.from("resumes").update({ page_breaks: onePage }).eq("id", id)).error).toBeNull();
    expect((await row()).page_breaks).toEqual(onePage);
  });

  it("both start empty, and can be cleared", async () => {
    const { client, id, row } = await setup();
    expect(await row()).toMatchObject({ card: null, page_breaks: null });
    await client.from("resumes").update({ card, page_breaks: breaks }).eq("id", id);
    expect((await client.from("resumes").update({ card: null, page_breaks: null }).eq("id", id)).error).toBeNull();
    expect(await row()).toMatchObject({ card: null, page_breaks: null });
  });

  it("another user can't read or write them (RLS)", async () => {
    const { client, id, row } = await setup();
    await client.from("resumes").update({ card, page_breaks: breaks }).eq("id", id);
    const other = (await createUser()).client as unknown as Client;

    const { data: seen } = await other.from("resumes").select("card, page_breaks").eq("id", id);
    expect(seen ?? []).toHaveLength(0);
    const { data: written } = await other
      .from("resumes")
      .update({ card: { v: 1, strength: 100 }, page_breaks: { key: "x", breaks: [] } })
      .eq("id", id)
      .select("id");
    expect(written ?? []).toHaveLength(0);
    expect(await row()).toMatchObject({ card, page_breaks: breaks });
  });

  it.each([
    ["an array", ["not", "an", "object"]],
    ["an empty object", {}],
    ["no version", { strength: 1 }],
    ["a null version", { v: null }],
    ["a string", "card"],
    ["a string version", { v: "1" }],
    ["over 16 KB", { v: 1, thumb: "x".repeat(17_000) }],
  ])("rejects a card that is %s", async (_label, bad) => {
    const { client, id } = await setup();
    expect((await client.from("resumes").update({ card: bad }).eq("id", id)).error).not.toBeNull();
  });

  it.each([
    ["an array", [1, 2]],
    ["an empty object", {}],
    ["missing the key", { breaks: [1] }],
    ["missing the breaks", { key: "k" }],
    ["a null key", { key: null, breaks: [] }],
    ["null breaks", { key: "k", breaks: null }],
    ["a string", "14,31"],
    ["a numeric key", { key: 3, breaks: [1] }],
    ["breaks that aren't a list", { key: "k", breaks: "14,31" }],
    ["more than 50 breaks", { key: "k", breaks: Array.from({ length: 51 }, (_, i) => i + 1) }],
    ["over 1 KB", { key: "k".repeat(1100), breaks: [] }],
  ])("rejects page breaks that are %s", async (_label, bad) => {
    const { client, id } = await setup();
    expect((await client.from("resumes").update({ page_breaks: bad }).eq("id", id)).error).not.toBeNull();
  });
});

describe("profiles.getting_started_dismissed_at", () => {
  const profile = async (id: string) => {
    const { data } = await adminUntyped
      .from("profiles")
      .select("getting_started_dismissed_at, credits, plan_id")
      .eq("id", id)
      .single();
    return data!;
  };

  it("starts empty; users can set and clear it on their own profile", async () => {
    const user = await createUser();
    const client = user.client as unknown as Client;
    expect((await profile(user.id)).getting_started_dismissed_at).toBeNull();

    const at = "2026-12-09T10:00:00+00:00";
    expect((await client.from("profiles").update({ getting_started_dismissed_at: at }).eq("id", user.id)).error).toBeNull();
    expect(new Date((await profile(user.id)).getting_started_dismissed_at).toISOString()).toBe(new Date(at).toISOString());

    expect((await client.from("profiles").update({ getting_started_dismissed_at: null }).eq("id", user.id)).error).toBeNull();
    expect((await profile(user.id)).getting_started_dismissed_at).toBeNull();
  });

  it("can't be set on another user's profile (RLS)", async () => {
    const [owner, other] = [await createUser(), await createUser()];
    const { data } = await (other.client as unknown as Client)
      .from("profiles")
      .update({ getting_started_dismissed_at: new Date().toISOString() })
      .eq("id", owner.id)
      .select("id");
    expect(data ?? []).toHaveLength(0);
    expect((await profile(owner.id)).getting_started_dismissed_at).toBeNull();
  });

  it("the new grant doesn't open credits, plan_id or consent to users", async () => {
    const user = await createUser();
    const client = user.client as unknown as Client;
    for (const patch of [{ credits: 100 }, { plan_id: "internal" }, { consent_version: "x" }]) {
      const { error } = await client.from("profiles").update(patch).eq("id", user.id);
      expect(error, JSON.stringify(patch)).not.toBeNull();
    }
    // Together with the allowed column, the whole update is refused.
    const { error } = await client
      .from("profiles")
      .update({ getting_started_dismissed_at: new Date().toISOString(), credits: 100 })
      .eq("id", user.id);
    expect(error).not.toBeNull();
    expect(await profile(user.id)).toMatchObject({ getting_started_dismissed_at: null, credits: 0, plan_id: "free" });
  });
});
