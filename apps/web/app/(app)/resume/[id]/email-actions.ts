"use server";

import { type ApplicationEmail, ApplicationEmailEditSchema, ApplicationEmailSchema, ResumeIdSchema } from "@jobtechuko/shared";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { actionConsent, type ConsentRequired } from "@/lib/consent";
import { dbErrorSummary } from "@/lib/supabase/errors";
import { createClient } from "@/lib/supabase/server";

/**
 * Autosave and delete for a tailored copy's application email
 * (`resumes.application_email`, metadata: never `data`, and neither bumps
 * the copy's updated_at). Both act only on the draft the student is looking
 * at: the write is conditional on its `createdAt`, so a newer draft (another
 * tab, Draft again) is never overwritten or deleted by an older screen.
 * No refresh(): the card keeps its own state (re-rendering would disturb typing).
 */

export type EmailSaveResult = { ok: true; savedAt: string } | { ok: false; error: string; code?: "replaced" };
export type EmailDeleteResult = { ok: true } | { ok: false; error: string; code?: "replaced" };
export type EmailReadResult = { ok: true; draft: ApplicationEmail | null } | { ok: false; error: string };

const DRAFT_REPLACED = "This draft was replaced by a newer one. Reload the page to see it.";
const NOT_FOUND = "Resume not found. It may have been deleted.";
const SAVE_FAILED = "Couldn't save. Check your connection and try again.";

const CreatedAtSchema = z.iso.datetime();

/** The draft's `createdAt` as stored: `application_email->>createdAt` compares it as text. */
const DRAFT_CREATED = "application_email->>createdAt";

export async function saveApplicationEmail(id: string, createdAt: string, edit: unknown): Promise<EmailSaveResult | ConsentRequired> {
  const user = await getCurrentUser();
  const denial = await actionConsent(user.id);
  if (denial) return denial;
  const parsedId = ResumeIdSchema.safeParse(id);
  if (!parsedId.success) return { ok: false, error: NOT_FOUND };
  if (!CreatedAtSchema.safeParse(createdAt).success) return { ok: false, error: DRAFT_REPLACED, code: "replaced" };
  const parsed = ApplicationEmailEditSchema.safeParse(edit);
  if (!parsed.success) {
    const field = String(parsed.error.issues[0]?.path[0] ?? "");
    return {
      ok: false,
      error: field === "to" ? "Check the email address in “To”." : field === "subject" ? "Write a subject on one line." : "Write the email before saving.",
    };
  }

  const supabase = await createClient();
  const read = await supabase
    .from("resumes")
    .select("application_email")
    .eq("id", parsedId.data)
    .eq("user_id", user.id)
    .maybeSingle();
  if (read.error) {
    console.error("application email: read failed", dbErrorSummary(read.error));
    return { ok: false, error: SAVE_FAILED };
  }
  if (!read.data) return { ok: false, error: NOT_FOUND };
  const stored = ApplicationEmailSchema.safeParse(read.data.application_email);
  if (!stored.success || stored.data.createdAt !== createdAt) return { ok: false, error: DRAFT_REPLACED, code: "replaced" };

  // The job, source and createdAt stay as stored; only what the student edits changes.
  const savedAt = new Date().toISOString();
  const next = ApplicationEmailSchema.parse({ ...stored.data, ...parsed.data, editedAt: savedAt });
  const write = await supabase
    .from("resumes")
    .update({ application_email: next })
    .eq("id", parsedId.data)
    .eq("user_id", user.id)
    .eq(DRAFT_CREATED, createdAt)
    .select("id");
  if (write.error) {
    console.error("application email: save failed", dbErrorSummary(write.error));
    return { ok: false, error: SAVE_FAILED };
  }
  // Replaced between the read and the write.
  if (!write.data || write.data.length === 0) return { ok: false, error: DRAFT_REPLACED, code: "replaced" };
  return { ok: true, savedAt };
}

/** Delete draft: clears the column only. The copy, its resume data and its job are unchanged. */
export async function deleteApplicationEmail(id: string, createdAt: string): Promise<EmailDeleteResult | ConsentRequired> {
  const user = await getCurrentUser();
  const denial = await actionConsent(user.id);
  if (denial) return denial;
  const parsedId = ResumeIdSchema.safeParse(id);
  if (!parsedId.success) return { ok: false, error: NOT_FOUND };
  if (!CreatedAtSchema.safeParse(createdAt).success) return { ok: false, error: DRAFT_REPLACED, code: "replaced" };

  const supabase = await createClient();
  const write = await supabase
    .from("resumes")
    .update({ application_email: null })
    .eq("id", parsedId.data)
    .eq("user_id", user.id)
    .eq(DRAFT_CREATED, createdAt)
    .select("id");
  if (write.error) {
    console.error("application email: delete failed", dbErrorSummary(write.error));
    return { ok: false, error: "Couldn't delete the draft. Check your connection and try again." };
  }
  if (write.data && write.data.length > 0) return { ok: true };

  // Nothing matched: already deleted (fine), or a newer draft is there (keep it).
  const read = await supabase
    .from("resumes")
    .select("application_email")
    .eq("id", parsedId.data)
    .eq("user_id", user.id)
    .maybeSingle();
  if (read.error) {
    console.error("application email: read failed", dbErrorSummary(read.error));
    return { ok: false, error: "Couldn't delete the draft. Check your connection and try again." };
  }
  if (!read.data) return { ok: false, error: NOT_FOUND };
  return read.data.application_email === null ? { ok: true } : { ok: false, error: DRAFT_REPLACED, code: "replaced" };
}

/**
 * The stored draft, read again after a Cancel: once the model had answered,
 * the draft was saved (and counted) even though the request was cancelled.
 */
export async function readApplicationEmail(id: string): Promise<EmailReadResult> {
  const user = await getCurrentUser();
  const parsedId = ResumeIdSchema.safeParse(id);
  if (!parsedId.success) return { ok: false, error: NOT_FOUND };
  const supabase = await createClient();
  const read = await supabase
    .from("resumes")
    .select("application_email")
    .eq("id", parsedId.data)
    .eq("user_id", user.id)
    .maybeSingle();
  if (read.error) {
    console.error("application email: read failed", dbErrorSummary(read.error));
    return { ok: false, error: "Couldn't check for a saved draft. Reload the page to see it." };
  }
  if (!read.data) return { ok: false, error: NOT_FOUND };
  return { ok: true, draft: ApplicationEmailSchema.safeParse(read.data.application_email).data ?? null };
}
