"use server";

import { type CoverLetter, CoverLetterEditSchema, CoverLetterSchema, ResumeIdSchema } from "@jobtechuko/shared";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { actionConsent, type ConsentRequired } from "@/lib/consent";
import { createClient } from "@/lib/supabase/server";

/**
 * Autosave and delete for a tailored copy's cover letter
 * (`resumes.cover_letter`, metadata: never `data`, and neither bumps
 * the copy's updated_at). Both act only on the draft the student is looking
 * at: the write is conditional on its `createdAt`, so a newer draft (another
 * tab, Draft again) is never overwritten or deleted by an older screen.
 * No refresh(): the card keeps its own state (re-rendering would disturb typing).
 */

export type LetterSaveResult = { ok: true; savedAt: string } | { ok: false; error: string; code?: "replaced" };
export type LetterDeleteResult = { ok: true } | { ok: false; error: string; code?: "replaced" };
export type LetterReadResult = { ok: true; draft: CoverLetter | null } | { ok: false; error: string };

const DRAFT_REPLACED = "This draft was replaced by a newer one. Reload the page to see it.";
const NOT_FOUND = "Resume not found. It may have been deleted.";
const SAVE_FAILED = "Couldn't save. Check your connection and try again.";

const CreatedAtSchema = z.iso.datetime();

/** The draft's `createdAt` as stored: `cover_letter->>createdAt` compares it as text. */
const DRAFT_CREATED = "cover_letter->>createdAt";

export async function saveCoverLetter(id: string, createdAt: string, edit: unknown): Promise<LetterSaveResult | ConsentRequired> {
  const user = await getCurrentUser();
  const denial = await actionConsent(user.id);
  if (denial) return denial;
  const parsedId = ResumeIdSchema.safeParse(id);
  if (!parsedId.success) return { ok: false, error: NOT_FOUND };
  if (!CreatedAtSchema.safeParse(createdAt).success) return { ok: false, error: DRAFT_REPLACED, code: "replaced" };
  const parsed = CoverLetterEditSchema.safeParse(edit);
  if (!parsed.success) return { ok: false, error: "Write three or four nonempty paragraphs before saving." };

  const supabase = await createClient();
  const read = await supabase
    .from("resumes")
    .select("cover_letter")
    .eq("id", parsedId.data)
    .eq("user_id", user.id)
    .maybeSingle();
  if (read.error) {
    console.error("cover letter: read failed", read.error.code);
    return { ok: false, error: SAVE_FAILED };
  }
  if (!read.data) return { ok: false, error: NOT_FOUND };
  const stored = CoverLetterSchema.safeParse(read.data.cover_letter);
  if (!stored.success || stored.data.createdAt !== createdAt) return { ok: false, error: DRAFT_REPLACED, code: "replaced" };

  // The job, source and createdAt stay as stored; only what the student edits changes.
  const savedAt = new Date().toISOString();
  const next = CoverLetterSchema.safeParse({ ...stored.data, ...parsed.data, editedAt: savedAt });
  if (!next.success) return { ok: false, error: "This letter is too long. Shorten it before saving." };
  const write = await supabase
    .from("resumes")
    .update({ cover_letter: next.data })
    .eq("id", parsedId.data)
    .eq("user_id", user.id)
    .eq(DRAFT_CREATED, createdAt)
    .select("id");
  if (write.error) {
    console.error("cover letter: save failed", write.error.code);
    return { ok: false, error: SAVE_FAILED };
  }
  // Replaced between the read and the write.
  if (!write.data || write.data.length === 0) return { ok: false, error: DRAFT_REPLACED, code: "replaced" };
  return { ok: true, savedAt };
}

/** Delete draft: clears the column only. The copy, its resume data and its job are unchanged. */
export async function deleteCoverLetter(id: string, createdAt: string): Promise<LetterDeleteResult | ConsentRequired> {
  const user = await getCurrentUser();
  const denial = await actionConsent(user.id);
  if (denial) return denial;
  const parsedId = ResumeIdSchema.safeParse(id);
  if (!parsedId.success) return { ok: false, error: NOT_FOUND };
  if (!CreatedAtSchema.safeParse(createdAt).success) return { ok: false, error: DRAFT_REPLACED, code: "replaced" };

  const supabase = await createClient();
  const write = await supabase
    .from("resumes")
    .update({ cover_letter: null })
    .eq("id", parsedId.data)
    .eq("user_id", user.id)
    .eq(DRAFT_CREATED, createdAt)
    .select("id");
  if (write.error) {
    console.error("cover letter: delete failed", write.error.code);
    return { ok: false, error: "Couldn't delete the draft. Check your connection and try again." };
  }
  if (write.data && write.data.length > 0) return { ok: true };

  // Nothing matched: already deleted (fine), or a newer draft is there (keep it).
  const read = await supabase
    .from("resumes")
    .select("cover_letter")
    .eq("id", parsedId.data)
    .eq("user_id", user.id)
    .maybeSingle();
  if (read.error) {
    console.error("cover letter: read failed", read.error.code);
    return { ok: false, error: "Couldn't delete the draft. Check your connection and try again." };
  }
  if (!read.data) return { ok: false, error: NOT_FOUND };
  return read.data.cover_letter === null ? { ok: true } : { ok: false, error: DRAFT_REPLACED, code: "replaced" };
}

/**
 * The stored draft, read again after a Cancel: once the model had answered,
 * the draft was saved (and counted) even though the request was cancelled.
 */
export async function readCoverLetter(id: string): Promise<LetterReadResult> {
  const user = await getCurrentUser();
  const parsedId = ResumeIdSchema.safeParse(id);
  if (!parsedId.success) return { ok: false, error: NOT_FOUND };
  const supabase = await createClient();
  const read = await supabase
    .from("resumes")
    .select("cover_letter")
    .eq("id", parsedId.data)
    .eq("user_id", user.id)
    .maybeSingle();
  if (read.error) {
    console.error("cover letter: read failed", read.error.code);
    return { ok: false, error: "Couldn't check for a saved draft. Reload the page to see it." };
  }
  if (!read.data) return { ok: false, error: NOT_FOUND };
  return { ok: true, draft: CoverLetterSchema.safeParse(read.data.cover_letter).data ?? null };
}
