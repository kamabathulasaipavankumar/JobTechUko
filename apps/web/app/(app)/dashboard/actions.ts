"use server";

import {
  DEFAULT_RESUME_TITLE,
  RESUME_TITLE_MAX,
  ResumeIdSchema,
  ResumeStartSchema,
  createEmptyResume,
  parseStoredResume,
} from "@jobtechuko/shared";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentUser, getProfile } from "@/lib/auth";
import { actionConsent, type ConsentRequired } from "@/lib/consent";
import { resumeMetadata } from "@/lib/resume-card";
import { renameResumeForCurrentUser } from "@/lib/resumes";
import { createClient } from "@/lib/supabase/server";

export type ResumeActionResult =
  | { ok: true; id?: string }
  | { ok: false; error?: string; fieldErrors?: Partial<Record<string, string[]>> };

const GENERIC_ERROR = "Something went wrong. Please try again.";
const NOT_FOUND = "Resume not found. It may have been deleted.";

/**
 * A new empty resume. `start` picks its layout: "first" (First Step, education
 * first; the default) or "experienced" (Professional: Summary, then Experience).
 */
export async function createResume(tracked?: string, start?: string): Promise<ResumeActionResult | ConsentRequired> {
  const parsedStart = ResumeStartSchema.optional().safeParse(start);
  if (!parsedStart.success) return { ok: false, error: GENERIC_ERROR };
  const user = await getCurrentUser();
  const denial = await actionConsent(user.id);
  if (denial) return denial;
  if (tracked && !await (await import("@/lib/job-tracker.server")).trackedTarget(user.id, tracked))
    return { ok: false, error: "This job is no longer available." };
  const profile = await getProfile();
  const email = user.email ?? "";
  const fullName = profile.fullName?.trim() || email.split("@")[0] || "Your name";

  const supabase = await createClient();
  const empty = createEmptyResume({ fullName, email, start: parsedStart.data });
  const { data, error } = await supabase
    .from("resumes")
    .insert({
      user_id: user.id,
      title: DEFAULT_RESUME_TITLE,
      data: empty,
      ...resumeMetadata(empty),
      // A new resume has one page (its header).
      page_breaks: null,
    })
    .select("id")
    .single();

  if (error) {
    console.error("createResume failed", error.code);
    return { ok: false, error: limitOr(error.message, GENERIC_ERROR) };
  }
  if (tracked) return { ok: true, id: data.id };
  redirect(`/resume/${data.id}`);
}

/** Inline rename on a dashboard card (the same rules as the editor's: 1-200 characters). */
export async function renameResume(id: string, title: string): Promise<ResumeActionResult | ConsentRequired> {
  const user = await getCurrentUser();
  const denial = await actionConsent(user.id);
  if (denial) return denial;
  const result = await renameResumeForCurrentUser({ id, title });
  if (!result.ok) return { ok: false, error: result.error ?? result.fieldErrors?.title?.[0] ?? GENERIC_ERROR };
  refresh();
  return { ok: true };
}

export async function duplicateResume(id: string): Promise<ResumeActionResult | ConsentRequired> {
  const parsedId = ResumeIdSchema.safeParse(id);
  if (!parsedId.success) return { ok: false, error: NOT_FOUND };

  const user = await getCurrentUser();
  const denial = await actionConsent(user.id);
  if (denial) return denial;
  const supabase = await createClient();
  const { data: source, error: readError } = await supabase
    .from("resumes")
    .select("title, data, template_id, ats_score, card, page_breaks")
    .eq("id", parsedId.data)
    .eq("user_id", user.id)
    .maybeSingle();

  if (readError) {
    console.error("duplicateResume read failed", readError.code);
    return { ok: false, error: GENERIC_ERROR };
  }
  if (!source) return { ok: false, error: NOT_FOUND };

  // The user's own document, copied as-is (the editor validates on load). Same
  // content, so the same card and page breaks; recomputed if the copy reads.
  const parsed = parseStoredResume(source.data);
  const metadata = parsed.success
    ? resumeMetadata(parsed.data)
    : { template_id: source.template_id, ats_score: source.ats_score, card: source.card };
  const { data: copy, error: insertError } = await supabase
    .from("resumes")
    .insert({
      user_id: user.id,
      title: `Copy of ${source.title}`.slice(0, RESUME_TITLE_MAX),
      data: source.data,
      ...metadata,
      page_breaks: source.page_breaks,
    })
    .select("id")
    .single();

  if (insertError) {
    console.error("duplicateResume insert failed", insertError.code);
    return { ok: false, error: limitOr(insertError.message, GENERIC_ERROR) };
  }

  refresh();
  return { ok: true, id: copy.id };
}

/**
 * Deletes for real. The dashboard calls it when the Undo toast runs out, or
 * straight away (`{ refresh: false }`) when the student navigates elsewhere
 * in the app meanwhile, where refreshing the old page would be wasted.
 */
export async function deleteResume(id: string, options?: { refresh?: boolean }): Promise<ResumeActionResult | ConsentRequired> {
  const parsedId = ResumeIdSchema.safeParse(id);
  if (!parsedId.success) return { ok: false, error: NOT_FOUND };

  const user = await getCurrentUser();
  const denial = await actionConsent(user.id);
  if (denial) return denial;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("resumes")
    .delete()
    .eq("id", parsedId.data)
    .eq("user_id", user.id)
    .select("id, job_id");

  if (error) {
    console.error("deleteResume failed", error.code);
    return { ok: false, error: GENERIC_ERROR };
  }
  if (data.length === 0) return { ok: false, error: NOT_FOUND };
  const jobId = data[0]!.job_id;
  if (jobId) await deleteJobIfUnused(user.id, jobId);

  if (options?.refresh !== false) refresh();
  return { ok: true };
}

/**
 * A tailored copy's job goes when the last resume using it does (the JD and
 * its extraction aren't kept for nothing). Best effort: a failure only leaves
 * the job (it's reused if the same JD is pasted again).
 */
async function deleteJobIfUnused(userId: string, jobId: string) {
  const supabase = await createClient();
  const { count, error } = await supabase
    .from("resumes")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("job_id", jobId);
  if (error || count === null) {
    if (error) console.error("job cleanup count failed", error.code);
    return;
  }
  if (count > 0) return;
  const { error: deleteError } = await supabase.from("jobs").delete().eq("id", jobId).eq("user_id", userId);
  if (deleteError) console.error("job cleanup failed", deleteError.code);
}

/** Hides the "Getting started" strip for good (stored on the profile, so every device agrees). */
export async function dismissGettingStarted(): Promise<ResumeActionResult | ConsentRequired> {
  const user = await getCurrentUser();
  const denial = await actionConsent(user.id);
  if (denial) return denial;
  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ getting_started_dismissed_at: new Date().toISOString() })
    .eq("id", user.id);
  if (error) {
    console.error("dismissGettingStarted failed", error.code);
    return { ok: false, error: GENERIC_ERROR };
  }
  refresh();
  return { ok: true };
}

/** The 50-resume cap (a database trigger) gets its own message. */
function limitOr(message: string | undefined, fallback: string) {
  return message?.includes("Resume limit")
    ? "You've reached 50 base resumes. Delete one you don't need, then try again."
    : fallback;
}
