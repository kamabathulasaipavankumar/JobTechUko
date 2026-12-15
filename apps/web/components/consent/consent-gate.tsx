import { needsConsent } from "@jobtechuko/shared";
import { getProfile } from "@/lib/auth";
import { ConsentDialog } from "./consent-dialog";

/**
 * Server part of the consent prompt: reads the profile (render inside <Suspense>).
 * It streams in after the page itself, so `data-consent` marks that it has been
 * decided ("needed" | "given"): e2e waits for it instead of guessing.
 */
export async function ConsentGate() {
  const profile = await getProfile();
  const needed = needsConsent(profile.consentVersion);
  return (
    <>
      <span hidden data-consent={needed ? "needed" : "given"} />
      <ConsentDialog key={String(needed)} needed={needed} />
    </>
  );
}
