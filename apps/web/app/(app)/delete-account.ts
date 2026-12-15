"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { signOutLocally } from "@/lib/supabase/sign-out";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export async function deleteAccount(expectedId: string, confirmation: string) {
  const user = await getCurrentUser();
  if (confirmation !== "delete my account") return { error: "Type delete my account exactly." };
  const client = await createClient();
  const jar = await cookies();
  try {
    // Recheck the session against Auth. A stale tab must never delete a newly signed-in account.
    const { data, error } = await client.auth.getUser();
    if (error || data.user?.id !== user.id || expectedId !== user.id) {
      return { error: "Your session has changed. Reload the page and check your account." };
    }
    // Only use the verified identity. Hard deletion cascades through the account's foreign keys.
    const result = await createAdminClient().auth.admin.deleteUser(user.id, false);
    if (result.error) return { error: "Unable to delete your account. Please try again later." };
  } catch {
    return { error: "We couldn't confirm deletion. Reload to check your account before trying again." };
  }

  await signOutLocally(client);
  jar.set("account-deleted", "1", { path: "/", sameSite: "lax", maxAge: 60 });
  redirect("/");
}
