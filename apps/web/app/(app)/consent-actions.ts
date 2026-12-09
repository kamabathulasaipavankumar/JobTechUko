"use server";

import { CURRENT_CONSENT_VERSION } from "@jobtechuko/shared";
import { refresh } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type ConsentResult = { ok: true } | { ok: false; error: string };

/**
 * Records that the signed-in user accepted the current Privacy Policy and
 * Terms. record_consent() only ever updates the caller's own profile; users
 * can't write the consent columns directly.
 */
export async function acceptConsent(): Promise<ConsentResult> {
  await getCurrentUser();
  const supabase = await createClient();
  const { error } = await supabase.rpc("record_consent", { p_version: CURRENT_CONSENT_VERSION });
  if (error) {
    console.error("record_consent failed", error.code);
    return { ok: false, error: "Couldn't save that. Check your connection and try again." };
  }
  refresh();
  return { ok: true };
}
