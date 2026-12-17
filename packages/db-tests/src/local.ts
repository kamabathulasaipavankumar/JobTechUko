import { execSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { CURRENT_CONSENT_VERSION, type Database } from "@jobtechuko/shared";

/**
 * Connection details for the LOCAL Supabase stack. CI sets them as env vars;
 * locally they come from `supabase status`. These are the well-known local
 * development keys, never production ones: refuse anything that isn't localhost.
 */
function localStack() {
  let url = process.env.SUPABASE_URL;
  let secretKey = process.env.SUPABASE_SECRET_KEY;
  let publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !secretKey || !publishableKey) {
    const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
    const out = execSync("pnpm exec supabase status -o json", { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    const status = JSON.parse(out.slice(out.indexOf("{"), out.lastIndexOf("}") + 1)) as Record<string, string>;
    url = status.API_URL;
    secretKey = status.SECRET_KEY;
    publishableKey = status.PUBLISHABLE_KEY;
  }
  if (!url || !secretKey || !publishableKey) {
    throw new Error("Local Supabase isn't running. Start it with `pnpm exec supabase start`.");
  }
  const host = new URL(url).hostname;
  if (host !== "127.0.0.1" && host !== "localhost") {
    throw new Error(`db-tests only run against a local stack, not ${host}.`);
  }
  return { url, secretKey, publishableKey };
}

export const stack = localStack();

const noSession = { auth: { persistSession: false, autoRefreshToken: false } };

/** Service-role client (the secret key): what the app's lib/supabase/admin.ts uses. */
export const admin: SupabaseClient<Database> = createClient<Database>(stack.url, stack.secretKey, noSession);

export const CONSENT = CURRENT_CONSENT_VERSION;

export type TestUser = { id: string; email: string; client: SupabaseClient<Database> };

const created: string[] = [];

/** A confirmed user, signed in with the publishable key (like the browser/app). */
export async function createUser({ consent = true }: { consent?: boolean } = {}): Promise<TestUser> {
  const email = `db-test-${randomUUID()}@example.test`;
  const password = `pw-${randomUUID()}`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: consent ? { full_name: "Db Test", consent_version: CONSENT } : { full_name: "Db Test" },
  });
  if (error || !data.user) throw error ?? new Error("createUser failed");
  created.push(data.user.id);

  const client = createClient<Database>(stack.url, stack.publishableKey, noSession);
  const { error: signInError } = await client.auth.signInWithPassword({ email, password });
  if (signInError) throw signInError;
  return { id: data.user.id, email, client };
}

/** Deletes every user created by this file (cascades to profiles and ai_usage). */
export async function deleteCreatedUsers() {
  for (const id of created.splice(0)) {
    await admin.auth.admin.deleteUser(id);
  }
}

type Feature = Database["public"]["Enums"]["ai_feature"];
type Status = Database["public"]["Enums"]["ai_usage_status"];

/** Inserts usage rows directly (service role), as if earlier calls had happened at `at`. */
export async function seedUsage(
  userId: string,
  feature: Feature,
  count: number,
  at: string,
  status: Status = "succeeded",
  source: "plan" | "topup" | "unmetered" = "plan",
) {
  if (count === 0) return;
  const month = istMonthStart(at);
  const day = istDay(at);
  const rows = Array.from({ length: count }, () => ({
    user_id: userId,
    feature,
    status,
    source,
    period_month: month,
    period_day: day,
    created_at: at,
  }));
  const { error } = await admin.from("ai_usage").insert(rows);
  if (error) throw error;
}

/** India-time helpers for building fixtures (the SQL versions are tested separately). */
export function istDay(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(iso));
}
export function istMonthStart(iso: string): string {
  return `${istDay(iso).slice(0, 7)}-01`;
}

/**
 * Untyped service-role client, for columns and parameters added by a migration
 * whose generated types only exist after the remote apply (CLAUDE.md workflow).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const adminUntyped = admin as unknown as SupabaseClient<any>;

export async function reserve(
  userId: string,
  feature: Feature,
  at: string,
  globalCap = 1_000_000,
  countsTowardGlobal?: boolean,
  /** reserve_usage's p_resource (one pending call per resource; migration *_application_email.sql). */
  resource?: string,
) {
  const args: Record<string, unknown> = {
    p_user: userId,
    p_feature: feature,
    p_global_daily_cap: globalCap,
    p_now: at,
  };
  if (countsTowardGlobal !== undefined) args.p_counts_toward_global = countsTowardGlobal;
  if (resource !== undefined) args.p_resource = resource;
  const { data, error } = await adminUntyped.rpc("reserve_usage", args);
  if (error) throw error;
  return data as { ok: true; id: string; source: string } | { ok: false; reason: string };
}

export async function credits(userId: string): Promise<number> {
  const { data, error } = await admin.from("profiles").select("credits").eq("id", userId).single();
  if (error) throw error;
  return data.credits;
}

export async function setCredits(userId: string, value: number) {
  const { error } = await admin.from("profiles").update({ credits: value }).eq("id", userId);
  if (error) throw error;
}
