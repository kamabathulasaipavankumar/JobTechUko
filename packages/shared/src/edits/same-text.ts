import { normalizeDashes } from "./dashes";

/** Whitespace-insensitive text comparison (models and forms differ in spacing). */
export function sameText(a: string | null | undefined, b: string | null | undefined): boolean {
  // Whitespace and dash look-alikes ("real‑time" with U+2011) don't make two texts different.
  const norm = (s: string | null | undefined) => normalizeDashes(s ?? "").replace(/\s+/g, " ").trim();
  return norm(a) === norm(b);
}
