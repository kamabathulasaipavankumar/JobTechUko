"use server";

import type { StoredAnalysis } from "@resumora/shared";
import { loadResumeForAnalysis, runResumeAnalysis } from "@/lib/ai/analysis-run";
import { getCurrentUser } from "@/lib/auth";

export type AnalyzeResult = { ok: true; analysis: StoredAnalysis } | { ok: false; error: string };

/**
 * "Get AI feedback" as a Server Action (no progress, no cancel). Kept only
 * until the Analysis mode moves to POST /api/resume/[id]/analysis (Step 2.4b
 * Merge 2); the logic lives in lib/ai/analysis-run.ts.
 */
export async function analyzeResume(id: string): Promise<AnalyzeResult> {
  const user = await getCurrentUser();
  const loaded = await loadResumeForAnalysis(user.id, id);
  if (!loaded.ok) return { ok: false, error: loaded.error };
  const result = await runResumeAnalysis({ userId: user.id, id: loaded.id, resume: loaded.resume });
  return result.ok ? { ok: true, analysis: result.analysis } : { ok: false, error: result.error };
}
