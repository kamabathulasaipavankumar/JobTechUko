import { z } from "zod";

/**
 * "Report a bug" (the `feedback` table). Matches the migration's checks:
 * message 5-2000 characters; the page as a path (+ query), never a full URL
 * or a #fragment, at most 300 characters.
 */
export const FEEDBACK_MESSAGE_MIN = 5;
export const FEEDBACK_MESSAGE_MAX = 2000;
export const FEEDBACK_PATH_MAX = 300;

export const FeedbackSchema = z.object({
  message: z
    .string()
    .trim()
    .min(FEEDBACK_MESSAGE_MIN, { message: "Tell us a little more (at least 5 characters)." })
    .max(FEEDBACK_MESSAGE_MAX, { message: `Use at most ${FEEDBACK_MESSAGE_MAX} characters.` }),
  pagePath: z.string().max(FEEDBACK_PATH_MAX).startsWith("/").optional(),
});
export type FeedbackInput = z.input<typeof FeedbackSchema>;

/**
 * The page to report: pathname + query, without the #fragment or the origin.
 * Too long → the query is dropped, then the path is cut.
 */
export function feedbackPagePath(pathname: string, search = ""): string {
  const path = pathname.startsWith("/") ? pathname : `/${pathname}`;
  const full = `${path}${search && !search.startsWith("?") ? `?${search}` : search}`;
  if (full.length <= FEEDBACK_PATH_MAX) return full;
  return path.slice(0, FEEDBACK_PATH_MAX);
}
