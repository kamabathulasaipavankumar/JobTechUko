"use server";

import { ResumeIdSchema, ResumeSchema, scoreResume } from "@jobtechuko/shared";
import { getCurrentUser } from "@/lib/auth";
import { renameResumeForCurrentUser, type RenameResult } from "@/lib/resumes";
import { createClient } from "@/lib/supabase/server";

export type SaveResult = { ok: true; savedAt: string } | { ok: false; error: string };

/**
 * Autosave target for the editor. Validates the WHOLE document with
 * ResumeSchema and writes it only to the current user's own row.
 * No refresh(): re-rendering the page would disturb the form mid-typing.
 */
export async function saveResumeData(id: string, data: unknown): Promise<SaveResult> {
  const user = await getCurrentUser();

  const parsedId = ResumeIdSchema.safeParse(id);
  if (!parsedId.success) return { ok: false, error: "Resume not found." };

  const parsed = ResumeSchema.safeParse(data);
  if (!parsed.success) {
    // The client only sends validated data, so this means a bug or tampering.
    console.error("saveResumeData: invalid resume data", parsed.error.issues.slice(0, 5));
    return { ok: false, error: "Some details look invalid. Please check the highlighted fields." };
  }

  const supabase = await createClient();
  const { data: rows, error } = await supabase
    .from("resumes")
    // ats_score: the rule-based score, so the dashboard can show it without selecting `data`.
    .update({ data: parsed.data, template_id: parsed.data.meta.templateId, ats_score: scoreResume(parsed.data).score })
    .eq("id", parsedId.data)
    .eq("user_id", user.id)
    .select("updated_at");

  if (error) {
    console.error("saveResumeData failed", error);
    return { ok: false, error: "Couldn't save. Check your connection and try again." };
  }
  if (!rows || rows.length === 0) {
    return { ok: false, error: "Resume not found. It may have been deleted." };
  }
  return { ok: true, savedAt: rows[0]!.updated_at };
}

/**
 * Inline rename in the editor's top bar. No refresh(): the editor keeps the
 * new title in its own state (a re-render would disturb the forms).
 */
export async function renameResumeTitle(id: string, title: string): Promise<RenameResult> {
  return renameResumeForCurrentUser({ id, title });
}
