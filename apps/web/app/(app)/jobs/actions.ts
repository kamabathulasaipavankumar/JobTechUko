"use server";

import { appliedStatus, fullDescription } from "@/lib/job-tracker";
import { jobRole, trackerToday } from "@jobtechuko/shared";
import { readShare, SHARE_COOKIE } from "@/lib/job-share";
import { cookies, headers } from "next/headers";
import { z } from "zod";
import { jobInput, trackerKey, trackerStatus, withAppliedDate, type Tables } from "@jobtechuko/shared";
import { getCurrentUser } from "@/lib/auth";
import { actionConsent } from "@/lib/consent";
import { jobsEnabled } from "@/lib/jobs-enabled";
import { createClient } from "@/lib/supabase/server";

type Job = Tables<"tracked_jobs">;
type Key = Pick<Job, "id" | "revision">;
const fail = (error: string, reload = false) => ({ ok: false as const, error, reload });
const conflict = fail("This job changed elsewhere — Reload to see the latest version.", true);
const retry = fail("We couldn't save that change. Please try again.");

async function access() {
  if (!jobsEnabled()) return fail("Jobs is unavailable.");
  const h = await headers();
  const protocol = h.get("x-forwarded-proto") ?? "https";
  if (h.get("origin") !== `${protocol}://${h.get("host")}` ||
      (h.has("sec-fetch-site") && h.get("sec-fetch-site") !== "same-origin")) return fail("Please reload this page.");
  const { id } = await getCurrentUser();
  const denied = await actionConsent(id);
  if (denied) return { ...denied, reload: true };
  const db = await createClient();
  return { ok: true as const, db, id };
}

function validate(input: unknown) {
  const parsed = jobInput.safeParse(input);
  if (!parsed.success) return fail("Check the job fields and dates. Use a valid public HTTP or HTTPS link.");
  return { ok: true as const, fields: withAppliedDate(parsed.data) };
}

async function clearShare(id: string) {
  const jar = await cookies();
  if (readShare(jar.get(SHARE_COOKIE)?.value)?.id === id) jar.delete(SHARE_COOKIE);
}

export async function cancelJobShare(id: string) {
  const ctx = await access();
  if (!ctx.ok) return ctx;
  await clearShare(id);
  return { ok: true as const };
}

export async function createJob(id: string, input: unknown, shareId?: string) {
  const ctx = await access();
  if (!ctx.ok) return ctx;
  if (!z.uuid().safeParse(id).success) return fail("Invalid job ID.");
  const form = validate(input);
  if (!form.ok) return form;
  const result = await ctx.db.from("tracked_jobs").insert({ id, ...form.fields }).select().single();
  async function created(row: Job) {
    if (shareId) await clearShare(shareId);
    return { ok: true as const, row };
  }
  if (!result.error) return created(result.data);
  const cap = result.error.code === "23514" && result.error.message === "Tracker limit reached";
  // The BEFORE trigger can report capacity before a duplicate primary key on a retry.
  if (result.error.code === "23505" || cap) {
    const existing = await ctx.db.from("tracked_jobs").select().eq("user_id", ctx.id).eq("id", id).maybeSingle();
    if (existing.data) return created(existing.data);
    if (cap && !existing.error) return fail("You have 500 saved jobs. Delete a job to make room for another.");
  }
  return retry;
}

type Change = { kind: "delete" } | { kind: "status"; status: string } |
  { kind: "edit"; input: unknown; confirmClear: boolean };

async function change(key: Key, request: Change) {
  const ctx = await access();
  if (!ctx.ok) return ctx;
  if (!trackerKey.safeParse(key).success) return conflict;
  const jobs = () => ctx.db.from("tracked_jobs");
  const match = { id: key.id, revision: key.revision, user_id: ctx.id };
  const current = await jobs().select().match(match).maybeSingle();
  if (current.error) return retry;
  if (!current.data) return conflict;
  const row = current.data;
  if (request.kind === "delete") {
    const deleted = await jobs().delete().match(match).select("id").maybeSingle();
    return deleted.error ? retry : deleted.data ? { ok: true as const, row } : conflict;
  }
  let fields;
  if (request.kind === "status") {
    const status = trackerStatus.safeParse(request.status);
    if (!status.success) return fail("Choose a valid status.");
    if (status.data === row.status) return { ok: true as const, row };
    fields = withAppliedDate({ status: status.data, applied_on: row.applied_on });
  } else {
    const form = validate(request.input);
    if (!form.ok) return form;
    if (row.applied_on && !form.fields.applied_on && request.confirmClear !== true)
      return fail("Confirm clearing the applied date.");
    fields = form.fields;
  }
  const result = await jobs().update(fields).match(match).select().maybeSingle();
  if (result.error) return retry;
  return result.data ? { ok: true as const, row: result.data } : conflict;
}

export async function updateJob(key: Key, input: unknown, confirmClear = false) {
  return change(key, { kind: "edit", input, confirmClear });
}
export async function changeJobStatus(key: Key, status: string) {
  return change(key, { kind: "status", status });
}
export async function deleteJob(key: Key) {
  return change(key, { kind: "delete" });
}

export async function jobHistory(id: string, before?: number) {
  const ctx = await access();
  if (!ctx.ok) return ctx;
  if (!z.uuid().safeParse(id).success || (before !== undefined && !Number.isSafeInteger(before))) return conflict;
  // RLS scopes each event through the parent job. Page by revision so new events cannot shift older pages.
  let query = ctx.db.from("tracked_job_events").select().eq("tracked_id", id);
  if (before !== undefined) query = query.lt("revision", before);
  const { data, error } = await query.order("revision", { ascending: false }).limit(51);
  return error ? fail("Could not load history.") : { ok: true as const, events: data.slice(0, 50), more: data.length > 50 };
}

export async function readJob(key: Key) {
  const ctx = await access();
  if (!ctx.ok) return ctx;
  if (!trackerKey.safeParse(key).success) return conflict;
  const { data, error } = await ctx.db.from("tracked_jobs").select()
    .match({ id: key.id, revision: key.revision, user_id: ctx.id }).maybeSingle();
  if (error) return fail("Could not load the job. Please try again.");
  return data ? { ok: true as const, row: data } : conflict;
}

export async function prepareJob(key: Key, description: string) {
  const ctx = await access();
  if (!ctx.ok) return ctx;
  if (!trackerKey.safeParse(key).success || typeof description !== "string" || !fullDescription(description))
    return fail("Paste the full job description (300–15,000 characters).");
  const { data, error } = await ctx.db.from("tracked_jobs").update({ description: description.trim() })
    .match({ ...key, user_id: ctx.id }).select("id").maybeSingle();
  return error ? retry : data ? { ok: true as const } : conflict;
}

// Independent of the resume save and AI ledger. A retry can only change the link.
export async function linkJob(key: Key, copyId: string, replace = false) {
  const ctx = await access();
  if (!ctx.ok) return ctx;
  if (!trackerKey.safeParse(key).success || !z.uuid().safeParse(copyId).success) return conflict;
  const { data: current, error } = await ctx.db.from("tracked_jobs").select("copy_id,revision")
    .match({ id: key.id, user_id: ctx.id }).maybeSingle();
  if (error) return retry;
  if (current?.copy_id === copyId) return { ok: true as const, id: key.id };
  if (!current || current.revision !== key.revision || (current.copy_id && replace !== true)) return conflict;
  const result = await ctx.db.from("tracked_jobs").update({ copy_id: copyId })
    .match({ ...key, user_id: ctx.id }).select("id").maybeSingle();
  if (result.error?.code === "23505") return fail("This copy is already linked to another job.");
  return result.error ? retry : result.data ? { ok: true as const, id: key.id } : conflict;
}

export async function markApplied(copy: string, expected: Key | null, date: string, details: unknown) {
  const ctx = await access();
  if (!ctx.ok) return ctx;
  if (!z.uuid().safeParse(copy).success || (expected !== null && !trackerKey.safeParse(expected).success)) return conflict;
  const applied_on = date === "" ? trackerToday() : date;
  if (!z.iso.date().safeParse(applied_on).success) return fail("Choose a valid applied date.");
  const match = { user_id: ctx.id, copy_id: copy };
  const { data: existing, error } = await ctx.db.from("tracked_jobs").select("id,revision,status").match(match).maybeSingle();
  if (error) return retry;
  if (existing) {
    if (expected?.id !== existing.id || expected.revision !== existing.revision) return conflict;
    const result = await ctx.db.from("tracked_jobs").update({ status: appliedStatus(existing.status), applied_on })
      .match({ ...match, ...expected }).select("id").maybeSingle();
    return result.error ? retry : result.data ? { ok: true as const, id: existing.id } : conflict;
  }
  if (expected) return conflict;
  const resume = await ctx.db.from("resumes").select("job:jobs(title,company,description)")
    .match({ id: copy, user_id: ctx.id }).not("tailoring", "is", null).maybeSingle();
  const job = resume.data?.job;
  const input = z.object({ company: z.string(), role: z.string() }).safeParse(details);
  if (!job || !input.success) return fail("The original job is unavailable.");
  const fields = validate({ role: jobRole(job) || input.data.role, company: job.company?.trim() || input.data.company,
    description: job.description, status: "applied", applied_on });
  if (!fields.ok) return fields;
  const result = await ctx.db.from("tracked_jobs").insert({ ...fields.fields, copy_id: copy }).select("id").single();
  if (result.error?.code === "23505") return conflict;
  if (result.error?.message === "Tracker limit reached") return fail("You have 500 saved jobs. Delete a job to make room for another.");
  return result.error ? retry : { ok: true as const, id: result.data.id };
}
