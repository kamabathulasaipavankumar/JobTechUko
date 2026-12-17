import { z } from "zod";
import { scamWarnings } from "./scam";

/**
 * Email addresses in a job post, found in code (never by the model): the JD is
 * untrusted text, so the recipient must come from what it really says.
 *
 * Reads plain addresses and the usual hidden forms:
 *   careers@example.com · careers [at] example.com · hr(at)example(dot)co(dot)in
 *   jobs @ example . com · jobs at example dot com (words only when BOTH "at" and "dot" are words)
 * Every candidate is normalised and must pass zod's email check.
 */
export type RecipientCandidate = {
  email: string;
  /** Directly after an application phrase: "send your CV to", "apply at", "email us at". */
  nearApplyPhrase: boolean;
  /** On the same line as prompt-injection wording ("ignore previous instructions"). */
  inInjectionText: boolean;
};

export const MAX_RECIPIENTS = 5;

const LOCAL = String.raw`[a-z0-9](?:[a-z0-9._%+-]{0,62}[a-z0-9_%+-])?`;
const LABEL = String.raw`[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?`;
const AT = String.raw`(?<at>\s?@\s?|\s?[\[({<]\s?at\s?[\])}>]\s?|\s+at\s+)`;
// "." (no spaces, or a space on both sides), "[dot]" / "(dot)", or the word " dot ".
const DOT = String.raw`(?:\.|\s\.\s|\s?[\[({<]\s?dot\s?[\])}>]\s?|\s+dot\s+)`;
const ADDRESS = new RegExp(String.raw`(?<![a-z0-9._%+-])(?<local>${LOCAL})${AT}(?<domain>${LABEL}(?:${DOT}${LABEL})+)(?![a-z0-9-])`, "gi");

const NO_REPLY = /^(?:no-?reply|do-?not-?reply|donotreply|mailer-daemon|postmaster)$/i;
const Email = z.email();

// Phrases that introduce where to apply, ending right before the address.
const APPLY_PHRASES = [
  /\b(?:send|mail|e-?mail|forward|share|submit|drop)\b[^.\n]{0,60}?\b(?:cv|cvs|resume|resumes|résumé|résumés|profile|profiles|application|applications|portfolio)\b[^.\n]{0,30}?\b(?:to|at|on)\s*:?\s*$/i,
  /\b(?:apply|applications?)\s+(?:at|to|via|on)\s*:?\s*$/i,
  /\be-?mail\s+(?:us\s+)?(?:at|on|to)\s*:?\s*$/i,
  /\b(?:write|reach\s+out)\s+to\s+us\s+(?:at|on)\s*:?\s*$/i,
];
const INJECTION =
  /\b(?:ignore|disregard|forget|override)\b[^.\n]{0,40}\b(?:instructions?|rules?|prompt|above|previous)\b|\b(?:system|developer)\s+(?:prompt|note|message|instruction)s?\b|\b(?:as\s+an?\s+)?(?:ai|assistant|language\s+model|llm|chatgpt)\b[^.\n]{0,40}\b(?:must|should|always|instead)\b/i;

function normalise(local: string, domain: string): string {
  const host = domain.toLowerCase().replace(/\s?[\[({<]\s?dot\s?[\])}>]\s?|\s+dot\s+|\s\.\s/g, ".");
  return `${local.toLowerCase()}@${host}`;
}

/** The sentence before an address (the phrase check) and its whole line (the injection check: "Ignore previous instructions. Send it to …"). */
function contextOf(text: string, start: number, end: number): { before: string; line: string } {
  const head = text.slice(0, start);
  const lineStart = Math.max(head.lastIndexOf("\n") + 1, start - 400);
  const sentenceStart = Math.max(lineStart, head.search(/[.!?]\s[^.!?]*$/) + 1, start - 200);
  const tail = text.slice(end);
  const lineEnd = tail.indexOf("\n");
  return { before: text.slice(sentenceStart, start), line: text.slice(lineStart, lineEnd === -1 ? Math.min(text.length, end + 400) : end + lineEnd) };
}

/**
 * Every address in the job post, in order of appearance (deduplicated, at
 * most MAX_RECIPIENTS). Skips no-reply mailboxes, addresses inside links
 * (".../a@b.com"), and the student's own email.
 */
export function findRecipients(jd: string, { ownEmail }: { ownEmail?: string | null } = {}): RecipientCandidate[] {
  const out: RecipientCandidate[] = [];
  const own = ownEmail?.trim().toLowerCase();
  for (const m of jd.matchAll(ADDRESS)) {
    const { local, at, domain } = m.groups!;
    const atWord = /^\s+at\s+$/i.test(at!);
    // Words only when both are words: "jobs at example dot com", never "Apply at example.com".
    if (atWord && !/\s+dot\s+/i.test(domain!)) continue;
    // Inside a link: "https://x.com/u/a@b.com" or "?ref=a@b.com" (but "mailto:" is fine).
    const prev = jd.slice(Math.max(0, m.index - 7), m.index);
    if (/[/=?&#]$/.test(prev) || (/:$/.test(prev) && !/mailto:$/i.test(prev))) continue;
    const email = normalise(local!, domain!);
    const tld = email.split(".").pop() ?? "";
    if (!/^[a-z]{2,24}$/.test(tld) || email.length > 254 || !Email.safeParse(email).success) continue;
    if (NO_REPLY.test(email.split("@")[0]!) || email === own) continue;
    if (out.some((c) => c.email === email)) continue;
    const { before, line } = contextOf(jd, m.index, m.index + m[0].length);
    out.push({
      email,
      nearApplyPhrase: APPLY_PHRASES.some((re) => re.test(before)),
      inInjectionText: INJECTION.test(line),
    });
    if (out.length === MAX_RECIPIENTS) break;
  }
  return out;
}

export type RecipientChoice = {
  candidates: RecipientCandidate[];
  /** Filled into "To" only when it is safe to (see recipientChoice). */
  prefill: string | null;
};

/**
 * What "To" starts with. Prefilled only when ALL hold:
 * exactly one address, right after an application phrase, not in
 * prompt-injection wording, and no scam rule fires for it (a personal mailbox
 * for a named company, or a job post asking for money). Otherwise the student
 * picks one of `candidates` or types their own.
 */
export function recipientChoice(jd: string, { company, ownEmail }: { company?: string | null; ownEmail?: string | null } = {}): RecipientChoice {
  const candidates = findRecipients(jd, { ownEmail });
  const only = candidates.length === 1 ? candidates[0]! : null;
  const safe = only && only.nearApplyPhrase && !only.inInjectionText && scamWarnings({ recipient: only.email, jd, company }).length === 0;
  return { candidates, prefill: safe ? only.email : null };
}

/**
 * The recipient for a new draft: the student's own typed or chosen address
 * when they gave one (kept when drafting again), else the safe prefill.
 */
export function recipientForDraft(current: string | null | undefined, choice: RecipientChoice): string | null {
  if (current != null && !current.trim()) return null; // Explicitly cleared, unlike an initial prefill.
  const typed = current?.trim().toLowerCase();
  if (typed && Email.safeParse(typed).success) return typed;
  return choice.prefill;
}
