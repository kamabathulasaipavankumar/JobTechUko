import type { Resume } from "../schemas/resume";
import { PRAISE_TERMS } from "./lexicon";
import { corpusHas, resumeCorpus } from "./never-invent";
import { PLACEHOLDER } from "./placeholders";
import type { TextEditCore } from "./schema";

/**
 * "No unverifiable praise": a proposal may not add a PRAISE_TERMS phrase
 * ("proven ability", "expert", "high-traffic", "industry-leading", ...) unless
 * the resume already uses it. Such claims aren't facts the never-invent check
 * sees (no number, no proper noun), but they overstate what the student wrote.
 * Hyphens count as spaces, so "large scale" and "large-scale" match alike.
 */
export type UnverifiedClaimResult = { ok: true } | { ok: false; found: string[] };

const unhyphen = (s: string) => s.replace(/[-‐‑–]/g, " ");

/** PRAISE_TERMS phrases in `text` that `corpus` (lowercased) doesn't contain. */
export function unverifiedClaims(text: string, corpus: string): string[] {
  const lower = ` ${unhyphen(text.replace(PLACEHOLDER, " ").toLowerCase())} `;
  const known = unhyphen(corpus);
  return PRAISE_TERMS.filter((term) => corpusHas(lower, unhyphen(term)) && !corpusHas(known, unhyphen(term)));
}

/** Checks one proposal's new text against the whole resume. Removals add nothing. */
export function checkUnverifiedClaims(resume: Resume, edit: TextEditCore & { id?: string }): UnverifiedClaimResult {
  if (edit.op === "remove") return { ok: true };
  const found = unverifiedClaims(edit.after, resumeCorpus(resume));
  return found.length ? { ok: false, found } : { ok: true };
}
