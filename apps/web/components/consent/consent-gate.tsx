import { needsConsent } from "@jobtechuko/shared";
import { getProfile } from "@/lib/auth";
import { ConsentDialog } from "./consent-dialog";

/** Server part of the consent prompt: reads the profile (render inside <Suspense>). */
export async function ConsentGate() {
  const profile = await getProfile();
  return needsConsent(profile.consentVersion) ? <ConsentDialog /> : null;
}
