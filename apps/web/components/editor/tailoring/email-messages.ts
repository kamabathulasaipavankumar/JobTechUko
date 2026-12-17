import { formatResetDate, type TemplateReason } from "@jobtechuko/shared";
import type { EmailUsage } from "@/lib/application-email/context";

/**
 * Words for the "Application drafts" card. Plain module (no "use client"):
 * the card and its tests share them.
 */

export const DRAFTS_HELP = "AI drafts and future cover letters share one monthly allowance; the free template is unlimited.";
export const IN_PROGRESS = "An email draft is already being generated for this resume.";
export const CANCEL_NOTE = "If the draft is already done, it will still be saved and counted. Cancelled drafts count toward today's limit.";
export const CANCELLED = "Cancelled. No draft was saved.";
export const SAVED_ANYWAY = "The draft was already done, so it was saved and counted.";
export const JOB_GONE = "This copy's job was deleted, so a new draft can't be made. Your saved draft still works.";
export const RESUME_NOT_SAVED = "Couldn't save your latest resume changes, so the email can't use them. Check your connection and try again.";
export const NETWORK = "The connection dropped. Check your connection and try again.";
export const GENERIC = "Something went wrong. Please try again.";
export const OUTDATED = "Your resume changed after this draft was made. Check that the email still matches it, or draft it again.";
export const REPLACED = "A newer draft of this email exists (made in another tab or window), so these edits can't be saved.";
export const TOO_LONG = "Too long for a link — use Copy All.";
export const BAD_TO = "Check the email address in “To”.";

/** Why AI wasn't used, for a template that came back from a "Draft with AI" request. */
export const FALLBACK: Readonly<Record<Exclude<TemplateReason, "chosen">, string>> = Object.freeze({
  quota: "Your application drafts for this month, or today's AI limit, are used up.",
  ai_off: "AI drafting is switched off right now.",
  filtered: "The AI's draft said things your resume doesn't show, so it was left out.",
  error: "The AI service didn't answer this time.",
});
export const FALLBACK_TAIL = "Here is the free template instead. No allowance was used.";

/** The line under "Draft with AI": what it costs and how many are left; `none` disables the button. */
export function aiCost(usage: EmailUsage | null): { text: string; none: boolean } {
  if (!usage) return { text: "Uses 1 of your application drafts this month.", none: false };
  const left = Math.max(0, usage.limit - usage.used);
  if (left > 0) return { text: `Uses 1 of your application drafts (${left} left this month).`, none: false };
  if (usage.credits > 0) return { text: "This month's application drafts are used up, so this uses 1 top-up credit.", none: false };
  return { text: `This month's application drafts are used up. They reset on ${formatResetDate(usage.nextReset)}.`, none: true };
}
