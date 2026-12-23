import { createClient } from "@supabase/supabase-js";
import { afterAll, describe, expect, it } from "vitest";
import { raceLastSlot } from "./last-slot";
import { admin, adminUntyped, createUser, deleteCreatedUsers, stack, type TestUser } from "./local";

afterAll(deleteCreatedUsers);

// Generated types follow remote apply.
const db = (user: TestUser) => user.client as unknown as typeof adminUntyped;
const job = { company: "Example", role: "Developer" };
const jobs = (user: TestUser) => db(user).from("tracked_jobs");
const events = (user: TestUser) => db(user).from("tracked_job_events");

async function resume(user: TestUser, tailored: boolean) {
  // A detached copy retains tailoring even after its job and base have gone.
  const { data, error } = await db(user).from("resumes").insert({
    user_id: user.id, title: "Example", data: { schemaVersion: 2 },
    tailoring: tailored ? { v: 1 } : null,
  }).select("id").single();
  expect(error).toBeNull();
  return data!.id as string;
}

describe("tracked jobs", () => {
  it("denies anonymous reads and writes", async () => {
    const anon = createClient(stack.url, stack.publishableKey, { auth: { persistSession: false } });
    for (const table of ["tracked_jobs", "tracked_job_events"]) {
      expect((await anon.from(table).select("*")).error?.code).toBe("42501");
    }
    expect((await anon.from("tracked_jobs").insert(job)).error?.code).toBe("42501");
  });

  it("allows owner CRUD without a consent predicate and records only initial and changed statuses", async () => {
    const owner = await createUser({ consent: false });
    const created = await jobs(owner).insert(job).select("*").single();
    expect(created.error).toBeNull();
    expect(created.data).toMatchObject({ user_id: owner.id, revision: 1, status: "saved" });
    const id = created.data!.id;
    const edit = await jobs(owner).update({ notes: "Private", status: "saved" }).eq("id", id).select("*").single();
    expect(edit.data).toMatchObject({ revision: 2, notes: "Private" });
    expect(Date.parse(edit.data!.updated_at)).toBeGreaterThanOrEqual(Date.parse(created.data!.updated_at));
    const applied = await jobs(owner).update({ status: "applied", applied_on: "2026-12-01" }).eq("id", id).select("*").single();
    expect(applied.data).toMatchObject({ revision: 3, status: "applied" });
    const history = await events(owner).select("revision,status").eq("tracked_id", id).order("revision");
    expect(history.data).toEqual([{ revision: 1, status: "saved" }, { revision: 3, status: "applied" }]);
    expect((await jobs(owner).update({ revision: 99 }).eq("id", id)).error?.code).toBe("42501");
    expect((await events(owner).insert({ tracked_id: id, revision: 4, status: "offer" })).error?.code).toBe("42501");
    expect((await events(owner).update({ status: "offer" }).eq("tracked_id", id)).error?.code).toBe("42501");
    expect((await events(owner).delete().eq("tracked_id", id)).error?.code).toBe("42501");
    expect((await jobs(owner).delete().eq("id", id).select("id")).data).toEqual([{ id }]);
    expect((await adminUntyped.from("tracked_job_events").select("*").eq("tracked_id", id)).data).toEqual([]);
  });

  it("hides other owners' rows and history and refuses forged ownership and copy links", async () => {
    const a = await createUser();
    const b = await createUser();
    const copy = await resume(a, true);
    const { data } = await jobs(a).insert(job).select("id").single();
    const id = data!.id;
    expect((await jobs(b).select("*").eq("id", id)).data).toEqual([]);
    expect((await events(b).select("*").eq("tracked_id", id)).data).toEqual([]);
    expect((await jobs(b).update({ role: "Other" }).eq("id", id).select()).data).toEqual([]);
    expect((await jobs(b).delete().eq("id", id).select()).data).toEqual([]);
    expect((await jobs(a).select("role").eq("id", id).single()).data).toEqual({ role: job.role });
    expect((await jobs(b).insert({ ...job, user_id: a.id })).error?.code).toBe("42501");
    expect((await jobs(a).update({ user_id: b.id }).eq("id", id)).error?.code).toBe("42501");
    expect((await jobs(b).insert({ ...job, copy_id: copy })).error?.code).toBe("23503");
    expect((await jobs(a).update({ copy_id: await resume(b, true) }).eq("id", id)).error?.code).toBe("23503");
  });

  it("rejects invalid fields and requires an applied date", async () => {
    const owner = await createUser();
    for (const bad of [
      { company: " " }, { company: "a".repeat(151) }, { role: "a".repeat(201) },
      { location: "a".repeat(151) }, { notes: "a".repeat(4001) }, { description: "a".repeat(15001) },
      { url: "https://example.org/" + "a".repeat(2048) }, { url: "javascript:alert(1)" },
      { url: "https://user@example.org" }, { url: "https://bad host" }, { url: "https://" },
      { work_mode: "unknown" }, { source: "unknown" }, { status: "unknown" }, { status: "applied" },
    ]) {
      expect((await jobs(owner).insert({ ...job, ...bad })).error?.code, Object.keys(bad)[0]).toBe("23514");
    }
  });

  it("requires a tailored copy, enforces uniqueness and clears the link on copy deletion", async () => {
    const owner = await createUser();
    expect((await jobs(owner).insert({ ...job, copy_id: await resume(owner, false) })).error?.code).toBe("23503");
    const linked = { ...job, copy_id: await resume(owner, true) };
    const { data } = await jobs(owner).insert(linked).select("id").single();
    expect((await jobs(owner).insert(linked)).error?.code).toBe("23505");
    expect((await db(owner).from("resumes").delete().eq("id", linked.copy_id)).error).toBeNull();
    expect((await jobs(owner).select("copy_id,revision").eq("id", data!.id).single()).data).toEqual({ copy_id: null, revision: 2 });
  });

  it("allows status and notes edits after a copy loses tailoring but rejects re-linking it", async () => {
    const owner = await createUser();
    const copy = await resume(owner, true);
    const linked = await jobs(owner).insert({ ...job, copy_id: copy }).select("id").single();
    expect(linked.error).toBeNull();
    const id = linked.data!.id;
    const cleared = await adminUntyped.from("resumes").update({ tailoring: null }).eq("id", copy).select("tailoring").single();
    expect(cleared.data).toEqual({ tailoring: null });

    const edits = { status: "interview", notes: "Prepare examples" };
    const updated = await jobs(owner).update(edits).eq("id", id).select("status,notes,copy_id").single();
    expect(updated.data).toEqual({ ...edits, copy_id: copy });

    const unlinked = await jobs(owner).update({ copy_id: null }).eq("id", id).select("copy_id").single();
    expect(unlinked.data).toEqual({ copy_id: null });
    const relink = await jobs(owner).update({ copy_id: copy }).eq("id", id);
    expect(relink.error).toMatchObject({ code: "23503", message: "Tailored copy unavailable" });
  });

  it("cascades account deletion through jobs and events", async () => {
    const owner = await createUser();
    const { data } = await jobs(owner).insert(job).select("id").single();
    const id = data!.id;
    expect((await events(owner).select("tracked_id")).data).toEqual([{ tracked_id: id }]);
    expect((await admin.auth.admin.deleteUser(owner.id)).error).toBeNull();
    expect((await adminUntyped.from("tracked_jobs").select("*").eq("id", id)).data).toEqual([]);
    expect((await adminUntyped.from("tracked_job_events").select("*").eq("tracked_id", id)).data).toEqual([]);
  });

  it("serializes concurrent 500th inserts per owner and permits updates and deletion at capacity", { timeout: 60_000 }, async () => {
    const owner = await createUser();
    const other = await createUser();
    expect((await jobs(owner).insert(Array.from({ length: 499 }, () => job))).error).toBeNull();
    const results = await raceLastSlot("tracker", owner.id, () => jobs(owner).insert(job).select("id").single(), async () => {
      expect((await jobs(other).insert(job)).error).toBeNull();
    });
    expect(results.filter((r) => !r.error)).toHaveLength(1);
    expect(results.find((r) => r.error)?.error).toMatchObject({ code: "23514", message: "Tracker limit reached" });
    const id = results.find((r) => !r.error)!.data!.id;
    const count = async () => (await jobs(owner).select("id", { head: true, count: "exact" })).count;
    expect(await count()).toBe(500);
    expect((await jobs(owner).update({ status: "offer" }).eq("id", id).select("revision").single()).data).toEqual({ revision: 2 });
    expect((await jobs(owner).delete().eq("id", id)).error).toBeNull();
    expect(await count()).toBe(499);
  });
});
