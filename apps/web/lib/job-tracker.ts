import { JD_MAX_CHARS, JD_MIN_CHARS } from "@jobtechuko/shared";

export type Target = { id: string; revision: number; role: string; company: string; copy_id: string | null };
export type Prefill = Target & { description: string; fingerprint: string };
export type Application = { id: string; revision: number; status: string; applied_on: string | null };

export function fullDescription(value: string) {
  const text = value.trim();
  return text.length >= JD_MIN_CHARS && text.length <= JD_MAX_CHARS &&
    !/(?:…|\.{3}|\b(?:read|see|show) more|\[truncated\])\s*$/i.test(text);
}

export function trackedHref(base: string, tracked: string) {
  return `/resume/${base}?view=tailoring&tracked=${encodeURIComponent(tracked)}`;
}

export function appliedStatus(status: string) {
  return status === "interview" || status === "offer" ? status : "applied";
}
