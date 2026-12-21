"use server";

import { FeedbackSchema } from "@jobtechuko/shared";
import { getCurrentUser } from "@/lib/auth";
import { actionConsent, type ConsentRequired } from "@/lib/consent";
import { createClient } from "@/lib/supabase/server";

export type FeedbackResult = { ok: true } | { ok: false; error: string; fieldError?: string };

/**
 * "Report a bug": one row in `feedback`, inserted with the user's own client
 * (RLS: own rows only; nobody but the service role reads them back, so no
 * `.select()` here). The database caps it at 20 reports per India day.
 * Logs carry the error code only, never the message text.
 */
export async function submitFeedback(input: { message: string; pagePath?: string }): Promise<FeedbackResult | ConsentRequired> {
  const user = await getCurrentUser();
  const denial = await actionConsent(user.id);
  if (denial) return denial;

  const parsed = FeedbackSchema.safeParse(input);
  if (!parsed.success) {
    const messageIssue = parsed.error.issues.find((i) => i.path[0] === "message");
    if (messageIssue) return { ok: false, error: messageIssue.message, fieldError: messageIssue.message };
    // A bad page path is our bug, not the user's: send the report without it.
    const retry = FeedbackSchema.safeParse({ message: input.message });
    if (!retry.success) return { ok: false, error: "Something went wrong. Please try again." };
    return insert(retry.data.message, undefined);
  }
  return insert(parsed.data.message, parsed.data.pagePath);
}

async function insert(message: string, pagePath: string | undefined): Promise<FeedbackResult> {
  const supabase = await createClient();
  const { error } = await supabase.from("feedback").insert({ message, page_path: pagePath ?? null });
  if (error) {
    console.error("submitFeedback failed", error.code);
    if (error.message.includes("feedback limit")) {
      return { ok: false, error: "You've sent a lot of reports today. Please try again tomorrow." };
    }
    return { ok: false, error: "Couldn't send your report. Check your connection and try again." };
  }
  return { ok: true };
}
