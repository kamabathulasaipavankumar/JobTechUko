import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { createClient } from "@supabase/supabase-js";
import { BASE_RESUME_REF_SELECT, RESUME_LIST_SELECT, TAILORED_COPIES_SELECT } from "@jobtechuko/shared";
import { afterAll, describe, expect, it } from "vitest";
import { adminUntyped, createUser, deleteCreatedUsers, reserve, stack, type TestUser } from "./local";

/**
 * Migrations 20261210095448_job_match_feature.sql and
 * 20261210095452_jobs_and_tailored_resumes.sql (Step 2.5): the jobs table
 * (owner only, limits, same JD = same job), tailored-copy links (same owner),
 * the 50 base + 200 tailored resume caps, and the job_match AI feature (no
 * monthly quota, 10 per hour, daily and global caps still apply).
 * New columns and the new enum value aren't in the generated types until the
 * remote apply, so these tests use untyped clients.
 */

afterAll(deleteCreatedUsers);

type Client = typeof adminUntyped;
const client = (user: TestUser) => user.client as unknown as Client;
const JD = `We are hiring a frontend developer. ${"Build React screens and REST API integrations with the team. ".repeat(6)}`;
const hash = (n: number) => n.toString(16).padStart(14, "0");
const minimalResume = (email: string) => ({ schemaVersion: 2, personal: { fullName: "Db Test", email, links: [] } });
// Not in the generated types yet (added by the migration under test).
const JOB_MATCH = "job_match" as unknown as "tailoring";

async function insertJob(user: TestUser, over: Record<string, unknown> = {}) {
  return client(user)
    .from("jobs")
    .insert({ user_id: user.id, title: "Frontend Developer", company: "Example Tech", description: JD, description_hash: hash(1), ...over })
    .select("id")
    .single();
}

async function insertResume(user: TestUser, over: Record<string, unknown> = {}) {
  return client(user)
    .from("resumes")
    .insert({ user_id: user.id, title: "Resume", data: minimalResume(user.email), ...over })
    .select("id")
    .single();
}

/** Inserts `count` rows for `user` with the service role (fast; the caps are row triggers, so bulk inserts are checked too). */
async function seedResumes(user: TestUser, count: number, jobId: string | null) {
  const rows = Array.from({ length: count }, (_, i) => ({ user_id: user.id, title: `Seed ${i}`, data: minimalResume(user.email), job_id: jobId }));
  const { error } = await adminUntyped.from("resumes").insert(rows);
  if (error) throw error;
}

describe("jobs: owner only, limits, one row per JD", () => {
  it("users read and change only their own jobs; anon sees nothing", async () => {
    const a = await createUser();
    const b = await createUser();
    const { data: job, error } = await insertJob(a);
    expect(error).toBeNull();
    const id = job!.id as string;

    expect((await client(b).from("jobs").select("id").eq("id", id)).data).toEqual([]);
    await client(b).from("jobs").update({ title: "Hijacked" }).eq("id", id);
    await client(b).from("jobs").delete().eq("id", id);
    const { data: still } = await adminUntyped.from("jobs").select("title").eq("id", id).single();
    expect(still!.title).toBe("Frontend Developer");

    // Inserting a job for someone else is refused by RLS.
    expect((await insertJob(b, { user_id: a.id, description_hash: hash(2) })).error?.code).toBe("42501");

    const anon = createClient(stack.url, stack.publishableKey, { auth: { persistSession: false } });
    expect((await anon.from("jobs").select("id")).data ?? []).toEqual([]);
  });

  it("checks the JD length, the hash shape and the analysis size", async () => {
    const user = await createUser();
    expect((await insertJob(user, { description: "Too short" })).error?.code).toBe("23514");
    expect((await insertJob(user, { description: "x".repeat(15_001) })).error?.code).toBe("23514");
    expect((await insertJob(user, { description_hash: "not-a-hash" })).error?.code).toBe("23514");
    expect((await insertJob(user, { title: "" })).error?.code).toBe("23514");
    expect((await insertJob(user, { analysis: { v: 1, big: "x".repeat(70_000) } })).error?.code).toBe("23514");
    expect((await insertJob(user, { analysis: [1, 2] })).error?.code).toBe("23514");
    expect((await insertJob(user)).error).toBeNull();
  });

  it("same JD = same job: the hash is unique per user, not across users", async () => {
    const a = await createUser();
    const b = await createUser();
    expect((await insertJob(a)).error).toBeNull();
    expect((await insertJob(a)).error?.code).toBe("23505");
    expect((await insertJob(b)).error).toBeNull();
  });

  it("users can't write user_id or created_at on update (column grants)", async () => {
    const user = await createUser();
    const { data: job } = await insertJob(user);
    const { error } = await client(user).from("jobs").update({ created_at: "2000-01-01T00:00:00Z" }).eq("id", job!.id);
    expect(error?.code).toBe("42501");
  });
});

describe("tailored copies: links to the same user's job and base resume", () => {
  it("accepts the user's own job and base; refuses another user's, and a resume as its own base", async () => {
    const a = await createUser();
    const b = await createUser();
    const { data: jobA } = await insertJob(a);
    const { data: baseA } = await insertResume(a);
    const { data: jobB } = await insertJob(b);
    const { data: baseB } = await insertResume(b);

    const ok = await insertResume(a, { job_id: jobA!.id, base_resume_id: baseA!.id, tailoring: { v: 1, matchBefore: 40, matchAfter: 70 } });
    expect(ok.error).toBeNull();

    expect((await insertResume(a, { job_id: jobB!.id })).error?.code).toBe("23503");
    expect((await insertResume(a, { base_resume_id: baseB!.id })).error?.code).toBe("23503");
    expect((await client(a).from("resumes").update({ job_id: jobB!.id }).eq("id", ok.data!.id)).error?.code).toBe("23503");
    expect((await client(a).from("resumes").update({ base_resume_id: baseA!.id }).eq("id", baseA!.id)).error?.code).toBe("23514");
  });

  it("checks the tailoring and content_hash shapes, and neither bumps updated_at", async () => {
    const user = await createUser();
    const { data: row } = await insertResume(user);
    const id = row!.id as string;
    await adminUntyped.from("resumes").update({ updated_at: "2000-01-01T00:00:00+00:00" }).eq("id", id);
    expect((await client(user).from("resumes").update({ tailoring: { matchAfter: 1 } }).eq("id", id)).error?.code).toBe("23514");
    expect((await client(user).from("resumes").update({ content_hash: "xyz" }).eq("id", id)).error?.code).toBe("23514");
    const { error } = await client(user).from("resumes").update({ tailoring: { v: 1 }, content_hash: hash(7) }).eq("id", id);
    expect(error).toBeNull();
    const { data } = await adminUntyped.from("resumes").select("updated_at").eq("id", id).single();
    expect(new Date(data!.updated_at).toISOString()).toBe("2000-01-01T00:00:00.000Z");
  });

  it("deleting the base keeps the copy (base_resume_id becomes null); deleting the job keeps it as a base resume", async () => {
    const user = await createUser();
    const { data: job } = await insertJob(user);
    const { data: base } = await insertResume(user);
    const { data: copy } = await insertResume(user, { job_id: job!.id, base_resume_id: base!.id });
    await client(user).from("resumes").delete().eq("id", base!.id);
    await client(user).from("jobs").delete().eq("id", job!.id);
    const { data } = await adminUntyped.from("resumes").select("job_id, base_resume_id").eq("id", copy!.id).single();
    expect(data).toEqual({ job_id: null, base_resume_id: null });
  });
});

describe("resume caps: 50 base resumes and 200 tailored copies", () => {
  it.each([
    { pool: "base", cap: 50, message: "Resume limit reached (50 per account)" },
    { pool: "tailored", cap: 200, message: "Tailored resume limit reached (200 per account)" },
  ])("serializes two creates for the last $pool slot without blocking another owner", { timeout: 60_000 }, async ({ pool, cap, message }) => {
    const owner = await createUser();
    const other = await createUser();
    const jobId = pool === "tailored" ? (await insertJob(owner)).data!.id : null;
    await seedResumes(owner, cap - 2, jobId);
    const create = () => insertResume(owner, { job_id: jobId });
    expect((await create()).error).toBeNull();

    // Hold the same key in a third session so both HTTP transactions are
    // demonstrably in flight before either can count. CI's local stack only.
    const holder = spawn("docker", [
      "exec", "-i", "supabase_db_Resumora", "psql", "-XqAt", "-U", "postgres", "-d", "postgres",
      "-v", "ON_ERROR_STOP=1", "-v", `owner=${owner.id}`,
    ]);
    const lines = createInterface({ input: holder.stdout })[Symbol.asyncIterator]();
    const query = async (sql: string) => {
      holder.stdin.write(sql + ";\n");
      const line = await lines.next();
      if (line.done) throw new Error("Local lock session closed unexpectedly");
      return line.value;
    };
    let pending;
    try {
      await query("begin; select 1 from pg_advisory_xact_lock(hashtextextended('resumes:' || :'owner', 0))");
      pending = Promise.all([create(), create()]);
      await expect.poll(
        () => query("select count(*) from pg_locks where locktype = 'advisory' and not granted and pg_backend_pid() = any(pg_blocking_pids(pid))"),
        { timeout: 10_000 },
      ).toBe("2");
      expect((await insertResume(other)).error).toBeNull();
    } finally {
      holder.stdin.end("rollback;\n");
    }
    const outcomes = await pending;
    expect(outcomes.filter((r) => !r.error)).toHaveLength(1);
    expect(outcomes.find((r) => r.error)?.error).toMatchObject({ code: "23514", message });
    const rows = client(owner).from("resumes").select("id", { count: "exact", head: true }).eq("user_id", owner.id);
    const final = await (jobId ? rows.eq("job_id", jobId) : rows.is("job_id", null));
    expect(final.count).toBe(cap);
  });

  it("counts base slots before import and enforces the cap if another save takes the last slot", { timeout: 60_000 }, async () => {
    const user = await createUser();
    const job = await insertJob(user);
    expect(job.error).toBeNull();
    const jobId = job.data!.id as string;
    const baseCount = async () => {
      const result = await client(user)
        .from("resumes")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id)
        .is("job_id", null);
      expect(result.error).toBeNull();
      return result.count;
    };

    await seedResumes(user, 1, null);
    await seedResumes(user, 49, jobId);
    expect(await baseCount()).toBe(1);
    expect((await insertResume(user, { title: "Imported resume" })).error).toBeNull();

    await seedResumes(user, 47, null);
    await seedResumes(user, 151, jobId);
    // Two tabs can both pass the capacity check before either saves.
    expect(await Promise.all([baseCount(), baseCount()])).toEqual([49, 49]);
    const duplicate = await insertResume(user, { title: "Copy of resume" });
    expect(duplicate.error).toBeNull();
    expect(await baseCount()).toBe(50);
    const lateImport = await insertResume(user, { title: "Imported after review" });
    expect(lateImport.error?.code).toBe("23514");
    expect(lateImport.error?.message).toContain("Resume limit reached");
    expect(await baseCount()).toBe(50);
  });

  it("counts the two pools separately, also when a row would move between them", { timeout: 60_000 }, async () => {
    const user = await createUser();
    const { data: job } = await insertJob(user);
    const jobId = job!.id as string;

    await seedResumes(user, 50, null);
    const base51 = await insertResume(user);
    expect(base51.error?.code).toBe("23514");
    expect(base51.error?.message).toContain("Resume limit reached");

    // Tailored copies have their own pool.
    await seedResumes(user, 199, jobId);
    const copy200 = await insertResume(user, { job_id: jobId });
    expect(copy200.error).toBeNull();
    const copy201 = await insertResume(user, { job_id: jobId });
    expect(copy201.error?.code).toBe("23514");
    expect(copy201.error?.message).toContain("Tailored resume limit reached");

    // Moving a copy into the full base pool (job_id -> null) is refused.
    expect((await client(user).from("resumes").update({ job_id: null }).eq("id", copy200.data!.id)).error?.code).toBe("23514");

    // Deleting the job (its copies become base resumes) still works: the foreign key's own update isn't capped.
    expect((await client(user).from("jobs").delete().eq("id", jobId)).error).toBeNull();
    const { count } = await adminUntyped.from("resumes").select("id", { count: "exact", head: true }).eq("user_id", user.id).is("job_id", null);
    expect(count).toBe(250);
  });

  it("caps jobs at 200 per user", { timeout: 60_000 }, async () => {
    const user = await createUser();
    const rows = Array.from({ length: 200 }, (_, i) => ({ user_id: user.id, title: `Job ${i}`, description: JD, description_hash: hash(1000 + i) }));
    const { error } = await adminUntyped.from("jobs").insert(rows);
    expect(error).toBeNull();
    const extra = await insertJob(user, { description_hash: hash(5) });
    expect(extra.error?.code).toBe("23514");
    expect(extra.error?.message).toContain("Job limit reached");
  });
});

describe("reserve_usage: job_match", () => {
  it("costs no monthly tailoring, and allows 10 per hour (cancelled calls count)", async () => {
    const user = await createUser();
    const at = (minute: number) => new Date(Date.UTC(2031, 5, 10, 6, minute)).toISOString();
    for (let i = 0; i < 9; i++) {
      const r = await reserve(user.id, JOB_MATCH, at(i));
      expect(r).toMatchObject({ ok: true, source: "unmetered" });
      if (r.ok) await adminUntyped.from("ai_usage").update({ status: "succeeded" }).eq("id", r.id);
    }
    const tenth = await reserve(user.id, JOB_MATCH, at(9));
    expect(tenth.ok).toBe(true);
    if (tenth.ok) await adminUntyped.from("ai_usage").update({ status: "refunded", error: "cancelled" }).eq("id", tenth.id);
    expect(await reserve(user.id, JOB_MATCH, at(10))).toEqual({ ok: false, reason: "hourly_limit" });

    // Tailorings are untouched by Match: the monthly quota is all there.
    expect(await reserve(user.id, "tailoring", at(11))).toMatchObject({ ok: true, source: "plan" });

    // An hour after the first call, one slot is free again.
    expect(await reserve(user.id, JOB_MATCH, at(61))).toMatchObject({ ok: true });
  });

  it("counts toward the per-user daily cap and the global cap", async () => {
    const user = await createUser();
    const at = "2031-06-12T06:00:00Z";
    // Global cap of 0 = AI off for calls that count toward it.
    expect(await reserve(user.id, JOB_MATCH, at, 0)).toEqual({ ok: false, reason: "global_cap" });
    // 50 calls today (any feature) block job_match too.
    const rows = Array.from({ length: 50 }, () => ({
      user_id: user.id, feature: "analysis", status: "succeeded", source: "plan", period_month: "2031-06-01", period_day: "2031-06-12", created_at: "2031-06-12T05:00:00Z",
    }));
    expect((await adminUntyped.from("ai_usage").insert(rows)).error).toBeNull();
    expect(await reserve(user.id, JOB_MATCH, at)).toEqual({ ok: false, reason: "user_daily_cap" });
  });

  it("the internal plan allows many Match calls an hour", async () => {
    const { data } = await adminUntyped.from("plans").select("id, hourly_job_matches").in("id", ["free", "internal"]).order("id");
    expect(data).toEqual([{ id: "free", hourly_job_matches: 10 }, { id: "internal", hourly_job_matches: 1000 }]);
  });
});

/**
 * The app's selects with embeds (packages/shared/src/dashboard/selects.ts),
 * exactly as the dashboard and the editor send them, through PostgREST as a
 * signed-in user. A relationship PostgREST can't resolve (PGRST200, as the
 * first dashboard query with a resumes → resumes embed did) fails here
 * instead of in every signed-in e2e test.
 */
describe("app selects with embeds resolve through PostgREST", () => {
  it("the dashboard list, its base refs and the Tailoring mode's copies", async () => {
    const user = await createUser();
    const { data: job } = await insertJob(user);
    const { data: base } = await insertResume(user, { title: "Base", content_hash: hash(7) });
    const { data: copy } = await insertResume(user, { title: "Copy", job_id: job!.id, base_resume_id: base!.id });

    const list = await user.client.from("resumes").select(RESUME_LIST_SELECT).order("title");
    expect(list.error).toBeNull();
    expect(list.data!.map((r) => [r.title, r.base_resume_id, r.job])).toEqual([
      ["Base", null, null],
      ["Copy", base!.id, { id: job!.id, title: "Frontend Developer", company: "Example Tech" }],
    ]);

    const bases = await user.client.from("resumes").select(BASE_RESUME_REF_SELECT).in("id", [base!.id]);
    expect(bases.error).toBeNull();
    expect(bases.data).toEqual([{ id: base!.id, title: "Base", content_hash: hash(7) }]);

    const copies = await user.client.from("resumes").select(TAILORED_COPIES_SELECT).eq("base_resume_id", base!.id);
    expect(copies.error).toBeNull();
    expect(copies.data!.map((r) => [r.id, r.job])).toEqual([[copy!.id, { title: "Frontend Developer", company: "Example Tech" }]]);
  });

  it("another user's rows and jobs never come back through the embeds", async () => {
    const a = await createUser();
    const b = await createUser();
    const { data: job } = await insertJob(a);
    await insertResume(a, { title: "A copy", job_id: job!.id });
    const list = await b.client.from("resumes").select(RESUME_LIST_SELECT);
    expect(list.error).toBeNull();
    expect(list.data).toEqual([]);
  });
});
