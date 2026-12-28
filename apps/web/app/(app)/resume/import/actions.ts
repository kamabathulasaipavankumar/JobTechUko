"use server";

import { chooseTemplate, ResumeSchema, ResumeTitleSchema, TemplateChoiceSchema } from "@jobtechuko/shared";
import { redirect } from "next/navigation";
import { z } from "zod";
import { rejectReview, saveReviewed } from "@/lib/ai/ledger";
import { getCurrentUser } from "@/lib/auth";
import { actionConsent, type ConsentRequired } from "@/lib/consent";
import { resumeMetadata } from "@/lib/resume-card";
import { createClient } from "@/lib/supabase/server";

const CreateImportedSchema = z.object({
  usageId: z.uuid().optional(),
  title: ResumeTitleSchema,
  /** A template, or "original" for the layout detected from the PDF. */
  template: TemplateChoiceSchema,
  data: ResumeSchema,
});

export type CreateImportedResult = { ok: false; error: string };

/**
 * "Create resume" on the import review screen: validates the WHOLE reviewed
 * document again and inserts it as a new row (B8: imports only ever create new
 * rows). Counts toward the 50-resume cap (enforced by a database trigger).
 * No AI call here: the import was already counted when the file was read.
 */
export async function createImportedResume(input: unknown, tracked?: string): Promise<CreateImportedResult | ConsentRequired> {
  const user = await getCurrentUser();
  const denial = await actionConsent(user.id);
  if (denial) return denial;
  const parsed = CreateImportedSchema.safeParse(input);
  if (!parsed.success) {
    await rejectReview(user.id, "import", input);
    return { ok: false, error: "Some details still need fixing. Check the highlighted fields." };
  }
  const { title, template, data } = parsed.data;
  const resume = { ...data, meta: chooseTemplate(data.meta, template) };

  const supabase = await createClient();
  const { data: row, error } = await saveReviewed(user.id, "import", parsed.data.usageId, () =>
    supabase
      .from("resumes")
      .insert({
        user_id: user.id,
        title,
        data: resume,
        ...resumeMetadata(resume),
      })
      .select("id")
      .single(),
  );
  if (error) {
    console.error("createImportedResume failed", error.code);
    return {
      ok: false,
      error: error.message?.includes("Resume limit")
        ? "You've reached 50 base resumes. Delete one you don't need, then try again."
        : "Couldn't create the resume. Check your connection and try again.",
    };
  }
  redirect(tracked ? await (await import("@/lib/job-tracker.server")).afterCreate(user.id, row.id, tracked) : `/resume/${row.id}`);
}
