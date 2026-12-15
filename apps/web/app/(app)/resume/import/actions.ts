"use server";

import { ResumeSchema, ResumeTitleSchema, TemplateIdSchema } from "@jobtechuko/shared";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { resumeMetadata } from "@/lib/resume-card";
import { createClient } from "@/lib/supabase/server";

const CreateImportedSchema = z.object({
  title: ResumeTitleSchema,
  templateId: TemplateIdSchema,
  data: ResumeSchema,
});

export type CreateImportedResult = { ok: false; error: string };

/**
 * "Create resume" on the import review screen: validates the WHOLE reviewed
 * document again and inserts it as a new row (B8: imports only ever create new
 * rows). Counts toward the 50-resume cap (enforced by a database trigger).
 * No AI call here: the import was already counted when the file was read.
 */
export async function createImportedResume(input: unknown): Promise<CreateImportedResult> {
  const user = await getCurrentUser();
  const parsed = CreateImportedSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Some details still need fixing. Check the highlighted fields." };
  }
  const { title, templateId, data } = parsed.data;
  const resume = { ...data, meta: { ...data.meta, templateId } };

  const supabase = await createClient();
  const { data: row, error } = await supabase
    .from("resumes")
    .insert({
      user_id: user.id,
      title,
      data: resume,
      ...resumeMetadata(resume),
    })
    .select("id")
    .single();
  if (error) {
    console.error("createImportedResume failed", error.code);
    return {
      ok: false,
      error: error.message?.includes("Resume limit")
        ? "You've reached 50 base resumes. Delete one you don't need, then try again."
        : "Couldn't create the resume. Check your connection and try again.",
    };
  }
  redirect(`/resume/${row.id}`);
}
