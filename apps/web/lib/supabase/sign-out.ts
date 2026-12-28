import "server-only";
import { SHARE_COOKIE } from "@/lib/job-share";
import { cookies } from "next/headers";
import { env } from "@/lib/env";
import type { createClient } from "./server";

/** Clear only this project's local session, even if Auth no longer recognizes the user. */
export async function signOutLocally(client: Awaited<ReturnType<typeof createClient>>) {
  const jar = await cookies();
  if (jar.getAll().some(c => c.name === SHARE_COOKIE)) jar.delete(SHARE_COOKIE);
  await client.auth.signOut({ scope: "local" }).catch(() => undefined);
  const key = `sb-${new URL(env.NEXT_PUBLIC_SUPABASE_URL).hostname.split(".")[0]}-auth-token`;
  for (const { name } of jar.getAll()) {
    if (name === key || name.startsWith(key + ".")) jar.delete(name);
  }
}
