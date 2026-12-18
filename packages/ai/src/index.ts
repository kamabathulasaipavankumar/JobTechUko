import "server-only";
export { ConcurrentDraftWrite, isServerSaveFailure } from "./save-failure";

/**
 * @jobtechuko/ai: server-only AI layer (Vercel AI SDK, Groq main + fallback,
 * optional Gemini, fake provider for tests). Every model call goes through
 * runMeteredTask: reserve -> call -> validate -> complete or refund.
 * ESLint blocks importing this package from client code (apps/web).
 */
export { parseAiConfig, type AiConfig, DEFAULT_GROQ_MAIN_MODEL, DEFAULT_GROQ_FALLBACK_MODEL } from "./config";
export { AiError, QuotaError, type AiErrorCode } from "./errors";
export { defineTask, type AiTask, type WireFormat } from "./task";
export { generateStructured, describeFailure, type GenerateResult } from "./generate";
export { runMeteredTask, type AiProgress, type MeteredResult, type PostProcess, type PostProcessTools, type Processed } from "./metered";
export type { UsageLedger, Reservation, CompletionMeta, ReserveOptions } from "./ledger";
export { createModels, type ModelOptions, type ModelRef } from "./providers";
export { healthCheckTask, HealthCheckSchema } from "./prompts/health-check";
export { resumeImportTask, fakeResumeImport, RESUME_IMPORT_INSTRUCTIONS } from "./prompts/resume-import";
export { resumeAnalysisTask, slimResumeForAi, fakeResumeAnalysis, RESUME_ANALYSIS_INSTRUCTIONS } from "./prompts/resume-analysis";
export { jobMatchTask, fakeJobExtraction, JOB_MATCH_INSTRUCTIONS, type JobMatchInput } from "./prompts/job-match";
export {
  resumeTailoringTask,
  fakeResumeTailoring,
  jobForAi,
  RESUME_TAILORING_INSTRUCTIONS,
  type TailoringInput,
  type TailoringTaskOutput,
} from "./prompts/resume-tailoring";
export {
  resumeTailoringRepairTask,
  tailorWithRepair,
  RESUME_TAILORING_REPAIR_INSTRUCTIONS,
  type RepairCall,
  type RepairStats,
  type TailoringRepairInput,
  type TailoringWithRepair,
} from "./prompts/resume-tailoring-repair";
export {
  applicationEmailTask,
  fakeApplicationEmail,
  jobForEmail,
  ApplicationEmailOutputSchema,
  APPLICATION_EMAIL_INSTRUCTIONS,
  type ApplicationEmailInput,
  type ApplicationEmailOutput,
} from "./prompts/application-email";
export {
  checkCoverLetter, COVER_LETTER_DROP_REASONS, coverLetterTask, filterCoverLetter,
  type CoverLetterDrop, type CoverLetterDropReason,
} from "./prompts/cover-letter";
