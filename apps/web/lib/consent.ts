import "server-only";
import { needsConsent } from "@jobtechuko/shared";
import { refresh } from "next/cache";
import { cache } from "react";
import { getCurrentUser, readProfile } from "./auth";

// Next may start page loaders independently of the layout. Share the decision
// only within this render, before any child starts its protected queries.
export const consentGateState = cache(async () => {
  const user = await getCurrentUser();
  const profile = await readProfile(user.id);
  if (!profile) return { state: "unavailable" as const, user };
  if (needsConsent(profile.consentVersion)) return { state: "needed" as const, user };
  return { state: "given" as const, user, profile };
});

const refused = {
  ok: false,
  reason: "consent_required",
  code: "consent_required", // existing AI clients use code, including streamed failures
  error: "Please review the Privacy Policy and Terms to continue.",
} as const;
export type ConsentRequired = typeof refused;

/** Only pass an id from the verified session. A missing/unreadable profile fails closed. */
export async function requireCurrentConsent(userId: string) {
  const profile = await readProfile(userId);
  return needsConsent(profile?.consentVersion) ? refused : null;
}

export async function actionConsent(userId: string) {
  const denial = await requireCurrentConsent(userId);
  if (denial) refresh(); // re-render the server gate at the same URL
  return denial;
}

// A reservation can still reject if the version changed after the preflight.
export function consentResponse(code: "consent_required" | "quota:consent_required" = refused.code) {
  return Response.json({ ...refused, code }, { status: 403, headers: { "Cache-Control": "private, no-store" } });
}

export async function routeConsent(userId: string) {
  const denial = await requireCurrentConsent(userId);
  return denial && consentResponse();
}
