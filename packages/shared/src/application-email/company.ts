import type { JobExtraction } from "../tailoring/job";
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

// Only stored non-identity fields can establish what the employer makes or does.
// Match a whole phrase within one field, never across a boundary between fields.
export function unsupportedCompanyClaim(line: string, job: JobExtraction): boolean {
  const facts = [...job.keywords, ...job.responsibilities, ...job.mustHave, ...job.niceToHave]
    .map(value => value.toLowerCase().replace(/\s+/g, " "));
  const company = companyMention(line, job.company).name;
  const text = (company ? line.replace(new RegExp(company.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), "the company") : line)
    .toLowerCase().replace(/\s+/g, " ");
  const owner = "(?:the|your) (?:company|business|organisation|organization|team)";
  const activity = "(?:builds?|develops?|provides?|offers?|operates?|delivers?|sells?|makes?|serves?|speciali[sz]es? in|focus(?:es)? on|is (?:a|an))";
  const marker = new RegExp(String.raw`\b(?:${owner}['’]s?|(?:you|${owner}) ${activity}|your)\s+`, "g");
  for (const match of text.matchAll(marker)) {
    const phrase = text.slice(match.index + match[0].length)
      .split(/[,;!?]|\.(?:\s|$)|\s+(?:using|with my|by applying|through my|where|which)\b/)[0]!.trim();
    if (/^(?:team|company|organisation|organization|projects?|role|position|requirements?|time|consideration|review|needs|priorities|job description|hiring process|work)(?: and consideration)?$/.test(phrase)) continue;
    if (!phrase || !facts.some(fact => corpusHas(fact, phrase))) return true;
  }
  return false;
}
