import { formatResetDate, type TemplateReason } from "@jobtechuko/shared";
import type { EmailUsage } from "@/lib/application-email/context";

/**
 * Words for the "Application drafts" card. Plain module (no "use client"):
 * the card and its tests share them.
 */

export const DRAFTS_HELP = "Free template: unlimited. Draft with AI: uses your monthly AI drafts.";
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
/** Shown when the encoded Gmail or mailto link would be longer than SAFE_LINK_LENGTH (the text is never cut). */
export const TOO_LONG = "Too long to open directly, use Copy All.";
/** To is the student's own address (case-insensitive): fine for a test, never blocking. */
export const OWN_ADDRESS = "This is your own address — fine for a test. Change it to the company's or recruiter's email before you send.";
export const BAD_TO = "Check the email address in “To”.";

/** Why AI wasn't used, for a template that came back from a "Draft with AI" request. */
export const FALLBACK: Readonly<Record<Exclude<TemplateReason, "chosen">, string>> = Object.freeze({
  quota: "Your AI drafts for this month, or today's AI limit, are used up.",
  ai_off: "AI drafting is switched off right now.",
  filtered: "The AI's draft said things your resume doesn't show, so it was left out.",
  error: "The AI service didn't answer this time.",
});
/** The draft's label: how it was made (`draft.source`). */
export const SOURCE_LABEL = Object.freeze({ ai: "Drafted with AI", template: "Free template" });
/** Short reason on the label when a Draft with AI request came back as the template. */
export const FALLBACK_SHORT: Readonly<Record<Exclude<TemplateReason, "chosen">, string>> = Object.freeze({
  quota: "AI drafts used up",
  ai_off: "AI switched off",
  filtered: "AI draft didn't pass our checks",
  error: "AI didn't answer",
});
export const FALLBACK_TAIL = "Here is the free template instead. No allowance was used.";

/** The line under "Draft with AI": what it costs in AI drafts and how many are left; `none` disables the button. */
export function aiCost(usage: EmailUsage | null): { text: string; none: boolean; confirm?: string } {
  if (!usage) return { confirm: "Uses 1 AI draft", text: "Uses 1 of your monthly AI drafts.", none: false };
  const left = Math.max(0, usage.limit - usage.used);
  if (left > 0) return { confirm: `Uses 1 AI draft (${left} left)`, text: `Uses 1 of your AI drafts (${left} left this month).`, none: false };
  if (usage.credits > 0) return { confirm: "Uses 1 top-up credit", text: "This month's AI drafts are used up, so this uses 1 top-up credit.", none: false };
  return { text: `This month's AI drafts are used up. They reset on ${formatResetDate(usage.nextReset)}.`, none: true };
}
