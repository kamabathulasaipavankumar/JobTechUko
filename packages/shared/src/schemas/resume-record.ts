import { z } from "zod";

/** Validation for rows in the `resumes` table (not the resume JSON itself). */

export const DEFAULT_RESUME_TITLE = "Untitled resume";
/** Matches the `char_length(title) between 1 and 200` check in the migration. */
export const RESUME_TITLE_MAX = 200;

export const ResumeIdSchema = z.uuid({ message: "Invalid resume id" });

export const ResumeTitleSchema = z
  .string()
  .trim()
  .min(1, { message: "Enter a title" })
  .max(RESUME_TITLE_MAX, { message: `Use at most ${RESUME_TITLE_MAX} characters` });

export const RenameResumeSchema = z.object({
  id: ResumeIdSchema,
  title: ResumeTitleSchema,
});

export type RenameResumeInput = z.infer<typeof RenameResumeSchema>;
