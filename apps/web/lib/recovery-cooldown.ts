import "server-only";
import { cookies } from "next/headers";

const KEY = "reset-wait";
const SECONDS = 60;

// Browser-wide backoff contains no address or account status. Supabase's own
// per-user and project limits still apply across devices and cleared cookies.
export async function resetWait(start = false): Promise<number> {
  const jar = await cookies();
  const remaining = Math.ceil((Number(jar.get(KEY)?.value) - Date.now()) / 1000);
  if (remaining > 0 && remaining <= SECONDS) return remaining;
  if (start) {
    jar.set(KEY, String(Date.now() + SECONDS * 1000), {
      path: "/forgot-password", httpOnly: true, sameSite: "lax", maxAge: SECONDS,
      secure: process.env.NODE_ENV === "production" && process.env.NEXT_PUBLIC_SITE_URL?.startsWith("https://"),
    });
  }
  return 0;
}

export const resetWaitSeconds = SECONDS;
