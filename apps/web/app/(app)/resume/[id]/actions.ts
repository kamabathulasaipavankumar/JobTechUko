"use server";

import { ResumeIdSchema, ResumeSchema, parseStoredResume } from "@jobtechuko/shared";
import { layoutKey } from "@jobtechuko/templates";
import { getCurrentUser } from "@/lib/auth";
import { actionConsent, type ConsentRequired } from "@/lib/consent";
import { resumeMetadata, storedPageBreaks } from "@/lib/resume-card";
import { renameResumeForCurrentUser, type RenameResult } from "@/lib/resumes";
import { createClient } from "@/lib/supabase/server";

export type SaveResult = { ok: true; savedAt: string } | { ok: false; error: string };

/**
 * Autosave target for the editor. Validates the WHOLE document with
 * ResumeSchema and writes it only to the current user's own row, with its
 * metadata (template, ATS score, dashboard card).
 *
 * `breaks`: the preview's page breaks, sent only when they were measured on
 * this exact document with its font loaded. Stored with the key computed here;
 * breaks that don't fit this resume are ignored (the data is still saved).
 *
 * No refresh(): re-rendering the page would disturb the form mid-typing.
 */
export async function saveResumeData(id: string, data: unknown, breaks?: unknown): Promise<SaveResult | ConsentRequired> {
  const user = await getCurrentUser();
  const denial = await actionConsent(user.id);
  if (denial) return denial;

  const parsedId = ResumeIdSchema.safeParse(id);
  if (!parsedId.success) return { ok: false, error: "Resume not found." };

  const parsed = ResumeSchema.safeParse(data);
  if (!parsed.success) {
    // The client only sends validated data, so this means a bug or tampering.
    console.error("saveResumeData: invalid resume data", parsed.error.issues.slice(0, 5));
    return { ok: false, error: "Some details look invalid. Please check the highlighted fields." };
  }

  const pageBreaks = breaks === undefined ? null : storedPageBreaks(parsed.data, breaks);
  const supabase = await createClient();
  const { data: rows, error } = await supabase
    .from("resumes")
    .update({
      data: parsed.data,
      ...resumeMetadata(parsed.data),
      ...(pageBreaks ? { page_breaks: pageBreaks } : {}),
    })
    .eq("id", parsedId.data)
    .eq("user_id", user.id)
    .select("updated_at");

  if (error) {
    console.error("saveResumeData failed", error.code);
    return { ok: false, error: "Couldn't save. Check your connection and try again." };
  }
  if (!rows || rows.length === 0) {
    return { ok: false, error: "Resume not found. It may have been deleted." };
  }
  return { ok: true, savedAt: rows[0]!.updated_at };
}

/**
 * Stores the preview's page breaks for the SAVED resume, when the font
 * finished loading after the last save (so the save itself carried none).
 * `key` is the layout the client measured; the breaks are stored only if it
 * is still the saved row's layout, so a newer save never gets older breaks.
 * Best effort: returns false instead of an error message.
 */
export async function savePageBreaks(id: string, key: string, breaks: unknown): Promise<boolean | ConsentRequired> {
  const user = await getCurrentUser();
  const denial = await actionConsent(user.id);
  if (denial) return denial;
  const parsedId = ResumeIdSchema.safeParse(id);
  if (!parsedId.success || typeof key !== "string") return false;

  const supabase = await createClient();
  const { data: row, error } = await supabase
    .from("resumes")
    .select("data")
    .eq("id", parsedId.data)
    .eq("user_id", user.id)
    .maybeSingle();
  if (error || !row) return false;

  const parsed = parseStoredResume(row.data);
  if (!parsed.success || layoutKey(parsed.data) !== key) return false;
  const pageBreaks = storedPageBreaks(parsed.data, breaks);
  if (!pageBreaks) return false;

  const { error: updateError } = await supabase
    .from("resumes")
    .update({ page_breaks: pageBreaks })
    .eq("id", parsedId.data)
    .eq("user_id", user.id);
  if (updateError) {
    console.error("savePageBreaks failed", updateError.code);
    return false;
  }
  return true;
}

/**
 * Inline rename in the editor's top bar. No refresh(): the editor keeps the
 * new title in its own state (a re-render would disturb the forms).
 */
export async function renameResumeTitle(id: string, title: string): Promise<RenameResult | ConsentRequired> {
  const user = await getCurrentUser();
  const denial = await actionConsent(user.id);
  if (denial) return denial;
  return renameResumeForCurrentUser({ id, title });
}
