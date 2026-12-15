/**
 * Version of the privacy notice + terms a user agrees to (DPDP consent).
 * Stored in profiles.consent_version (format checked in the DB: YYYY-MM-DD).
 * Bump it when the notice changes materially: every user is asked again.
 */
export const CURRENT_CONSENT_VERSION = "2026-12-14";

/** True when the stored version is missing or older than the current notice. */
export function needsConsent(version: string | null | undefined): boolean {
  return !version || version < CURRENT_CONSENT_VERSION;
}
