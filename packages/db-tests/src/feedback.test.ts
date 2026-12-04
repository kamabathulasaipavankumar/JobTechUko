import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, describe, expect, it } from "vitest";
import { adminUntyped, createUser, deleteCreatedUsers, stack } from "./local";

/**
 * Migration 20261204071509_feedback.sql: "Report a bug". Users may only insert
 * their own rows (message + page path); nobody but the service role reads,
 * changes or deletes them; length checks; at most 20 rows per user per India day.
 * The table isn't in the generated types until the remote apply, hence `untyped`.
 */

afterAll(deleteCreatedUsers);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const untyped = (client: SupabaseClient<any>) => client as unknown as SupabaseClient<any>;

async function rowsOf(userId: string) {
  const { data, error } = await adminUntyped.from("feedback").select("id, user_id, message, page_path").eq("user_id", userId);
  if (error) throw error;
  return data as Array<{ id: string; user_id: string; message: string; page_path: string | null }>;
}

describe("feedback: insert own rows only", () => {
  it("a signed-in user can send feedback; user_id comes from the session", async () => {
    const user = await createUser();
    const { error } = await untyped(user.client).from("feedback").insert({ message: "The preview froze.", page_path: "/resume/x?view=edit" });
    expect(error).toBeNull();
    expect(await rowsOf(user.id)).toMatchObject([{ user_id: user.id, message: "The preview froze.", page_path: "/resume/x?view=edit" }]);
  });

  it("can't set user_id (no column grant), so can't send as someone else", async () => {
    const [user, other] = [await createUser(), await createUser()];
    const { error } = await untyped(user.client).from("feedback").insert({ user_id: other.id, message: "Pretending to be other." });
    expect(error?.code).toBe("42501");
    expect(await rowsOf(other.id)).toHaveLength(0);
  });

  it("can't read, update or delete feedback, not even their own", async () => {
    const user = await createUser();
    await untyped(user.client).from("feedback").insert({ message: "Something broke here." });
    const [row] = await rowsOf(user.id);

    const read = await untyped(user.client).from("feedback").select("id");
    expect(read.error?.code).toBe("42501");

    const update = await untyped(user.client).from("feedback").update({ message: "Changed text here." }).eq("id", row!.id);
    expect(update.error?.code).toBe("42501");

    const del = await untyped(user.client).from("feedback").delete().eq("id", row!.id);
    expect(del.error?.code).toBe("42501");

    expect(await rowsOf(user.id)).toMatchObject([{ message: "Something broke here." }]);
  });

  it("anonymous visitors can't send feedback", async () => {
    const anon = createClient(stack.url, stack.publishableKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { error } = await anon.from("feedback").insert({ message: "Anonymous report." });
    expect(error?.code).toBe("42501");
  });
});

describe("feedback: bounds", () => {
  it("message must be 5-2000 characters; page_path is a path of at most 300 characters", async () => {
    const user = await createUser();
    const insert = (row: Record<string, unknown>) => untyped(user.client).from("feedback").insert(row);
    expect((await insert({ message: "abcd" })).error?.code).toBe("23514");
    expect((await insert({ message: "x".repeat(2001) })).error?.code).toBe("23514");
    expect((await insert({ message: "Fine message", page_path: "https://evil.example/" })).error?.code).toBe("23514");
    expect((await insert({ message: "Fine message", page_path: `/${"a".repeat(300)}` })).error?.code).toBe("23514");
    expect((await insert({ message: "x".repeat(2000), page_path: "/dashboard" })).error).toBeNull();
    expect(await rowsOf(user.id)).toHaveLength(1);
  });

  it("at most 20 reports per user per day; other users are unaffected", async () => {
    const [user, other] = [await createUser(), await createUser()];
    for (let i = 0; i < 20; i++) {
      const { error } = await untyped(user.client).from("feedback").insert({ message: `Report number ${i}` });
      expect(error).toBeNull();
    }
    const refused = await untyped(user.client).from("feedback").insert({ message: "One too many reports" });
    expect(refused.error?.message).toMatch(/feedback limit/);
    expect(await rowsOf(user.id)).toHaveLength(20);

    const { error } = await untyped(other.client).from("feedback").insert({ message: "A different user." });
    expect(error).toBeNull();
  });
});
