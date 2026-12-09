import "server-only";
import { UsageSummarySchema, type UsageSummary } from "@jobtechuko/shared";
import { createClient } from "@/lib/supabase/server";

/**
 * The signed-in user's plan usage (get_my_usage: their own rows only, via RLS).
 * Returns null on failure so the header never breaks the page.
 */
export async function getMyUsage(): Promise<UsageSummary | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_my_usage");
  if (error) {
    console.error("get_my_usage failed", error.code);
    return null;
  }
  const parsed = UsageSummarySchema.safeParse(data);
  if (!parsed.success) {
    console.error("get_my_usage returned an unexpected shape");
    return null;
  }
  return parsed.data;
}
