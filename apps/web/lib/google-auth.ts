import "server-only";
import { env } from "./env";

export const GOOGLE_ATTEMPT = "google-attempt";
export const GOOGLE_DESTINATION = "google-destination";

export function googleEnabled(host: string | null) {
  if (process.env.GOOGLE_AUTH_ENABLED !== "true") return false;
  const site = new URL(env.NEXT_PUBLIC_SITE_URL);
  if (process.env.VERCEL_ENV === "production") return host === site.host;
  return !process.env.VERCEL_ENV && !process.env.VERCEL && site.hostname === "localhost";
}
