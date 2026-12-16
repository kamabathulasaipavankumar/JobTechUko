import "server-only";
import { cookies } from "next/headers";

const KEY = "reset-wait";
// Playwright runs a production build, so NODE_ENV alone cannot identify the test stack.
const localRecoveryTest =
  !process.env.VERCEL &&
  process.env.CI === "true" &&
  process.env.CI_LOCAL_RECOVERY === "1" &&
  process.env.NEXT_PUBLIC_SITE_URL === "http://localhost:3100" &&
  /^http:\/\/(localhost|127\.0\.0\.1):54321\/?$/.test(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "");
const SECONDS = localRecoveryTest ? 8 : 60;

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
