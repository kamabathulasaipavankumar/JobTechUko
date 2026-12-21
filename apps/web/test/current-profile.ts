import { CURRENT_CONSENT_VERSION } from "@jobtechuko/shared";
import type { Profile } from "@/lib/auth";

export async function currentProfile(): Promise<Profile> {
  return { fullName: "Asha Rao", consentVersion: CURRENT_CONSENT_VERSION, gettingStartedDismissedAt: null };
}
