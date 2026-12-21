import { formatPhone } from "../format/contact";
import { importedPhone } from "../import/display";
import type { Resume } from "../schemas/resume";
import type { ApplicationEmail } from "./schema";

export const GREETING = "Dear Hiring Manager,";
export const ATTACHED = "I have attached my resume for your review.";

/**
 * Longest Gmail compose or mailto link we hand to a browser. Mail apps and
 * Gmail cut or refuse longer ones; we never cut the text ourselves: the
 * button is disabled and the student uses Copy All instead.
 */
export const SAFE_LINK_LENGTH = 1900;

/** The body the student edits: the greeting, then the sentences in two short paragraphs. */
export function bodyFromLines(lines: readonly string[]): string {
  const first = lines.slice(0, 2).join(" ");
  const rest = lines.slice(2).join(" ");
  return [GREETING, first, rest].filter(Boolean).join("\n\n");
}

/** The signature, built from the copy every time (never stored, never written by the model). */
export function signatureLines(resume: Resume, includePhone: boolean): string[] {
  const phone = includePhone && resume.personal.phone ? (importedPhone(resume) ?? formatPhone(resume.personal.phone)) : null;
  return [ATTACHED, "", "Regards,", resume.personal.fullName, ...(phone ? [phone] : [])];
}

export type ComposedEmail = {
  to: string | null;
  subject: string;
  /** The body plus the signature: what Copy Body copies and the links carry. */
  body: string;
  /** "To", "Subject" and the body: what Copy All copies. */
  all: string;
};

export function composeEmail(draft: Pick<ApplicationEmail, "to" | "subject" | "body" | "includePhone">, resume: Resume): ComposedEmail {
  const body = [draft.body.trimEnd(), "", ...signatureLines(resume, draft.includePhone)].join("\n");
  const all = [...(draft.to ? [`To: ${draft.to}`] : []), `Subject: ${draft.subject}`, "", body].join("\n");
  return { to: draft.to, subject: draft.subject, body, all };
}

export type MailLink = { ok: true; href: string } | { ok: false; reason: "tooLong" };

const enc = (s: string) => encodeURIComponent(s);
/** Line breaks as CRLF, as mail clients expect in a link (RFC 6068). */
const crlf = (s: string) => s.replace(/\r?\n/g, "\r\n");
const within = (href: string): MailLink => (href.length <= SAFE_LINK_LENGTH ? { ok: true, href } : { ok: false, reason: "tooLong" });

/** Gmail's web compose window, prefilled. */
export function gmailLink(email: ComposedEmail): MailLink {
  const to = email.to ? `&to=${enc(email.to)}` : "";
  return within(`https://mail.google.com/mail/?view=cm&fs=1${to}&su=${enc(email.subject)}&body=${enc(crlf(email.body))}`);
}

/** The device's mail app. The address stays readable ("@" unescaped); it was validated as one address. */
export function mailtoLink(email: ComposedEmail): MailLink {
  const to = email.to ? enc(email.to).replace(/%40/g, "@") : "";
  return within(`mailto:${to}?subject=${enc(email.subject)}&body=${enc(crlf(email.body))}`);
}

// Run once on generated body paragraphs. Never rewrite the subject or a user's edits.
export function limitJobTitle(lines: readonly string[], role?: string | null) {
  const title = role?.trim();
  if (!title) return [...lines];
  const literal = title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}])(?:(?:the|a|an)\\s+)?${literal}(?![\\p{L}\\p{N}])(?:\\s+(?:role|position)\\b)?`, "giu");
  let mentions = 0;
  return lines.map(line => line.replace(pattern, (match, offset: number) => {
    if (++mentions <= 2) return match;
    return /(?:^|[.!?])\s*$/.test(line.slice(0, offset)) ? "This role" : "this role";
  }));
}
