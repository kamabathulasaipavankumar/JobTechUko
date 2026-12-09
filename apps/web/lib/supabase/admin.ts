import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@jobtechuko/shared";
import { env } from "@/lib/env";
import { getSupabaseSecretKey } from "@/lib/env.server";

/**
 * Service-role Supabase client (SUPABASE_SECRET_KEY). It BYPASSES RLS.
 * Use it only for the server-only usage functions (reserve_usage,
 * complete_usage, refund_usage) and other trusted admin tasks, never with
 * input you haven't validated, and never from client code (ESLint blocks it).
 */
let client: SupabaseClient<Database> | undefined;

export function createAdminClient(): SupabaseClient<Database> {
  client ??= createClient<Database>(env.NEXT_PUBLIC_SUPABASE_URL, getSupabaseSecretKey(), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return client;
}
