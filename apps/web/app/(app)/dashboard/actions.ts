"use server";

import {
  DEFAULT_RESUME_TITLE,
  RESUME_TITLE_MAX,
  RenameResumeSchema,
  ResumeIdSchema,
  createEmptyResume,
  scoreResume,
} from "@resumora/shared";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getCurrentUser, getProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type ResumeActionResult =
  | { ok: true }
  | { ok: false; error?: string; fieldErrors?: Partial<Record<string, string[]>> };

const GENERIC_ERROR = "Something went wrong. Please try again.";
const NOT_FOUND = "Resume not found. It may have been deleted.";

export async function createResume(): Promise<ResumeActionResult> {
  const user = await getCurrentUser();
  const profile = await getProfile();
  const email = user.email ?? "";
  const fullName = profile.fullName?.trim() || email.split("@")[0] || "Your name";

  const supabase = await createClient();
  const empty = createEmptyResume({ fullName, email });
  const { data, error } = await supabase
    .from("resumes")
    .insert({
      user_id: user.id,
      title: DEFAULT_RESUME_TITLE,
      data: empty,
      ats_score: scoreResume(empty).score,
    })
    .select("id")
    .single();

  if (error) {
    console.error("createResume failed", error);
    return { ok: false, error: GENERIC_ERROR };
  }
  redirect(`/resume/${data.id}`);
}

export async function renameResume(
  _prev: ResumeActionResult | null,
  formData: FormData,
): Promise<ResumeActionResult> {
  const parsed = RenameResumeSchema.safeParse({
    id: formData.get("id"),
    title: formData.get("title"),
  });
  if (!parsed.success) {
    return { ok: false, fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }

  const user = await getCurrentUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("resumes")
    .update({ title: parsed.data.title })
    .eq("id", parsed.data.id)
    .eq("user_id", user.id)
    .select("id");

  if (error) {
    console.error("renameResume failed", error);
    return { ok: false, error: GENERIC_ERROR };
  }
  if (data.length === 0) return { ok: false, error: NOT_FOUND };

  refresh();
  return { ok: true };
}

export async function duplicateResume(id: string): Promise<ResumeActionResult> {
  const parsedId = ResumeIdSchema.safeParse(id);
  if (!parsedId.success) return { ok: false, error: NOT_FOUND };

  const user = await getCurrentUser();
  const supabase = await createClient();
  const { data: source, error: readError } = await supabase
    .from("resumes")
    .select("title, data, template_id, ats_score")
    .eq("id", parsedId.data)
    .eq("user_id", user.id)
    .maybeSingle();

  if (readError) {
    console.error("duplicateResume read failed", readError);
    return { ok: false, error: GENERIC_ERROR };
  }
  if (!source) return { ok: false, error: NOT_FOUND };

  const { error: insertError } = await supabase.from("resumes").insert({
    user_id: user.id,
    title: `Copy of ${source.title}`.slice(0, RESUME_TITLE_MAX),
    // The user's own document, copied as-is; the editor validates on load.
    data: source.data,
    template_id: source.template_id,
    ats_score: source.ats_score,
  });

  if (insertError) {
    console.error("duplicateResume insert failed", insertError);
    return { ok: false, error: GENERIC_ERROR };
  }

  refresh();
  return { ok: true };
}

export async function deleteResume(id: string): Promise<ResumeActionResult> {
  const parsedId = ResumeIdSchema.safeParse(id);
  if (!parsedId.success) return { ok: false, error: NOT_FOUND };

  const user = await getCurrentUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("resumes")
    .delete()
    .eq("id", parsedId.data)
    .eq("user_id", user.id)
    .select("id");

  if (error) {
    console.error("deleteResume failed", error);
    return { ok: false, error: GENERIC_ERROR };
  }
  if (data.length === 0) return { ok: false, error: NOT_FOUND };

  refresh();
  return { ok: true };
}
