import { corpusHas } from "../edits/never-invent";

const LEGAL_SUFFIX = /(?:,?\s+)(?:pvt\.?\s+ltd|private\s+limited|ltd|limited|llp|inc|llc|corp|co)\.?$/i;

/** Only the full name or the complete trading name can supply new words. */
export function companyMention(line: string, company?: string | null) {
  const full = company?.trim();
  if (!full) return { name: "", partial: false };
  const base = full.replace(LEGAL_SUFFIX, "");
  const lower = line.toLowerCase();
  const name = [full, base].find(candidate => corpusHas(lower, candidate)) ?? "";
  // A partial target may already occur in a different employer on the resume.
  // Check it separately from the token-based never-invent rules.
  const target = /\b(?:at|join|joining|work for|working for|role with|position with)\s+([^,;!?]+)$/i.exec(line)?.[1]?.replace(/\.$/, "").trim();
  const partial = !!target && ![full, base].some(n => n.replace(/\.$/, "").toLowerCase() === target.toLowerCase())
    && target.split(/\s+/).every(word => corpusHas(full.toLowerCase(), word));
  return { name, partial };
}
