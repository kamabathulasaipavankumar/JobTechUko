import "server-only";
import { RenameResumeSchema, ResumeIdSchema } from "@jobtechuko/shared";
import { z } from "zod";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type ResumeSummary = { id: string; title: string; updatedAt: string; atsScore: number | null };

/** The current user's resumes, newest first. Never selects `data` (can be large). */
export async function listResumes(): Promise<ResumeSummary[]> {
  const user = await getCurrentUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("resumes")
    .select("id, title, updated_at, ats_score")
    .eq("user_id", user.id)
    .order("updated_at", { ascending: false });

  if (error) throw new Error(`Could not load resumes: ${error.message}`);
  return data.map((r) => ({ id: r.id, title: r.title, updatedAt: r.updated_at, atsScore: r.ats_score }));
}

/** One resume owned by the current user, or a 404. */
export async function getResume(id: string) {
  const parsedId = ResumeIdSchema.safeParse(id);
  if (!parsedId.success) notFound();

  const user = await getCurrentUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("resumes")
    .select("id, title, data, template_id, updated_at, analysis")
    .eq("id", parsedId.data)
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) throw new Error(`Could not load resume: ${error.message}`);
  if (!data) notFound();
  return data;
}

export type RenameResult =
  | { ok: true; title: string }
  | { ok: false; error?: string; fieldErrors?: Partial<Record<string, string[]>> };

/**
 * Renames one of the current user's resumes (dashboard dialog and the
 * editor's inline rename). Validates with RenameResumeSchema (1-200 chars,
 * as the DB checks) and filters by user_id on top of RLS.
 */
export async function renameResumeForCurrentUser(input: { id: unknown; title: unknown }): Promise<RenameResult> {
  const parsed = RenameResumeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: z.flattenError(parsed.error).fieldErrors };

  const user = await getCurrentUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("resumes")
    .update({ title: parsed.data.title })
    .eq("id", parsed.data.id)
    .eq("user_id", user.id)
    .select("id");

  if (error) {
    console.error("renameResume failed", error.code);
    return { ok: false, error: "Something went wrong. Please try again." };
  }
  if (data.length === 0) return { ok: false, error: "Resume not found. It may have been deleted." };
  return { ok: true, title: parsed.data.title };
}

const updatedAtFormat = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  dateStyle: "medium",
  timeStyle: "short",
});

/** Formats a timestamp in India time (servers run in UTC). */
export function formatUpdatedAt(iso: string) {
  return updatedAtFormat.format(new Date(iso));
}
