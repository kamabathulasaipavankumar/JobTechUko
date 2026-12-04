"use server";

import { resumeAnalysisTask } from "@resumora/ai";
import {
  ResumeIdSchema,
  StoredAnalysisSchema,
  hashResumeContent,
  nextMonthlyReset,
  parseStoredResume,
  type AnalysisResult,
  type StoredAnalysis,
} from "@resumora/shared";
import { getCurrentUser } from "@/lib/auth";
import { filterSuggestions, totalDropped } from "@/lib/ai/analysis";
import { aiErrorAttempts, aiErrorCode, aiErrorMessage } from "@/lib/ai/messages";
import { runAi } from "@/lib/ai/run";
import { createClient } from "@/lib/supabase/server";

export type AnalyzeResult = { ok: true; analysis: StoredAnalysis } | { ok: false; error: string };

/**
 * "Get AI feedback" for one resume, using the analysis quota.
 * - Reads the SAVED resume (the editor flushes autosave first), owner-checked.
 * - reserve -> model -> validate -> post-filter -> complete, or refund (runAi).
 * - The post-filter drops proposals that are stale, invalid, invent facts or
 *   drop the student's skills, organizations or numbers; only counts are
 *   recorded (total on the usage row; per reason in the log and the stored analysis).
 * - Stores the result in resumes.analysis with the content hash it was made
 *   from. It NEVER writes resumes.data (B8): accepted changes go through the
 *   editor and autosave.
 */
export async function analyzeResume(id: string): Promise<AnalyzeResult> {
  const user = await getCurrentUser();
  const parsedId = ResumeIdSchema.safeParse(id);
  if (!parsedId.success) return { ok: false, error: "Resume not found." };

  const supabase = await createClient();
  const { data: row, error: readError } = await supabase
    .from("resumes")
    .select("data")
    .eq("id", parsedId.data)
    .eq("user_id", user.id)
    .maybeSingle();
  if (readError) {
    console.error("analyzeResume read failed", readError.code);
    return { ok: false, error: "Couldn't load your resume. Check your connection and try again." };
  }
  if (!row) return { ok: false, error: "Resume not found. It may have been deleted." };

  const parsed = parseStoredResume(row.data);
  if (!parsed.success) return { ok: false, error: "This resume's saved data couldn't be read." };
  const resume = parsed.data;

  let analysis: StoredAnalysis;
  try {
    const result = await runAi(resumeAnalysisTask, { resume }, {
      postProcess: ({ discarded, ...data }: AnalysisResult & { discarded: number }) => {
        const { kept, reasons } = filterSuggestions(resume, data.suggestions);
        // `discarded`: proposals that weren't valid edits (or targeted a non-editable field) as returned.
        const dropReasons = { ...reasons, invalidTarget: reasons.invalidTarget + discarded };
        return { data: { ...data, suggestions: kept, dropReasons }, droppedSuggestions: totalDropped(dropReasons) };
      },
    });
    // Counts only, never content: what the post-filter removed and why.
    if (result.droppedSuggestions) console.info("analyzeResume dropped suggestions", result.data.dropReasons);
    analysis = StoredAnalysisSchema.parse({
      version: 1,
      summary: result.data.summary,
      strengths: result.data.strengths,
      gaps: result.data.gaps,
      sections: result.data.sections,
      suggestions: result.data.suggestions,
      dropped: result.droppedSuggestions ?? 0,
      dropReasons: result.data.dropReasons,
      hash: hashResumeContent(resume),
      model: result.model,
      createdAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error("analyzeResume failed", aiErrorCode(error), aiErrorAttempts(error));
    return { ok: false, error: aiErrorMessage(error, nextMonthlyReset(new Date())) };
  }

  const { error: writeError } = await supabase
    .from("resumes")
    .update({ analysis, analysis_hash: analysis.hash, analyzed_at: analysis.createdAt })
    .eq("id", parsedId.data)
    .eq("user_id", user.id);
  if (writeError) {
    // The feedback was produced (and counted); show it even if storing it failed.
    console.error("analyzeResume store failed", writeError.code);
  }
  return { ok: true, analysis };
}
