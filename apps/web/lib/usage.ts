import "server-only";
import { UsageSummarySchema, type UsageSummary } from "@jobtechuko/shared";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

/**
 * The signed-in user's plan usage (get_my_usage: their own rows only, via RLS).
 * Returns null on failure so the header never breaks the page. Memoised per
 * request (the header and the dashboard both read it).
 */
export const getMyUsage = cache(async (): Promise<UsageSummary | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_my_usage");
  if (error) {
    console.error("get_my_usage failed", error.code);
    return null;
  }
  // The RPC returns SQL NULL when the session, profile or plan is unavailable.
  if (data === null) return null;
  const parsed = UsageSummarySchema.safeParse(data);
  if (!parsed.success) {
    console.error("get_my_usage returned an unexpected shape");
    return null;
  }
  return parsed.data;
});
