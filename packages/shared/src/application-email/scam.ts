import { normalizeDashes } from "../edits/dashes";

/**
 * Personal mailbox providers. A job post that names a company but asks for
 * applications at one of these is a common recruitment-scam pattern in India.
 * Business mail on Zoho (zoho.com) is excluded: companies use it for their own domains.
 */
export const FREE_MAIL_DOMAINS: readonly string[] = Object.freeze([
  "gmail.com", "googlemail.com", "yahoo.com", "yahoo.co.in", "yahoo.in", "ymail.com", "rocketmail.com",
  "outlook.com", "outlook.in", "hotmail.com", "hotmail.co.in", "live.com", "live.in", "msn.com",
  "rediffmail.com", "rediff.com", "icloud.com", "me.com", "aol.com", "proton.me", "protonmail.com",
  "gmx.com", "mail.com", "yandex.com", "zohomail.com", "zohomail.in",
]);

export function isFreeMailAddress(email: string): boolean {
  const domain = email.toLowerCase().split("@")[1] ?? "";
  return FREE_MAIL_DOMAINS.includes(domain);
}

export type ScamWarning =
  | { kind: "freeMail"; domain: string; company: string; message: string }
  | { kind: "fee"; found: string; message: string };

// "registration fee", "security deposit", "training charges", "refundable amount", …
const FEE_WORDS =
  /\b(?:registration|security|training|processing|application|joining|onboarding|documentation|verification|kit|uniform|interview|refundable|caution)\s+(?:fee|fees|charge|charges|deposit|amount|money)\b/gi;
// "pay Rs. 500", "deposit ₹2,000", "transfer INR 1500"
const PAY_AMOUNT = /\b(?:pay|deposit|transfer|send)\s+(?:a\s+|an\s+|the\s+)?(?:amount\s+of\s+)?(?:rs\.?|inr|₹)\s*\d/gi;
// "pay via UPI", "send it on PhonePe": a payment app only after a payment verb (a fintech job may "integrate UPI").
const PAY_APP = /\b(?:pay|send|transfer|deposit)\b[^.\n]{0,40}?\b(?:upi|paytm|phonepe|gpay|google pay)\b/gi;
// Wording that says the opposite: "no registration fee", "we never ask for any fee", "fee reimbursement".
const NEGATED = /\b(?:no|not|never|without|zero|free of|nor)\b[^.\n]{0,30}$/i;

/** Fee or payment requests in a job post, as written (deduplicated). */
export function feeMentions(jd: string): string[] {
  const text = normalizeDashes(jd);
  const found: string[] = [];
  for (const re of [FEE_WORDS, PAY_AMOUNT, PAY_APP]) {
    for (const m of text.matchAll(re)) {
      const before = text.slice(Math.max(0, m.index - 40), m.index);
      const after = text.slice(m.index + m[0].length, m.index + m[0].length + 20);
      if (NEGATED.test(before) || /^\s*(?:reimburs|waiver|waived|is\s+not|not\s+required)/i.test(after)) continue;
      const value = m[0].trim();
      if (!found.some((f) => f.toLowerCase() === value.toLowerCase())) found.push(value);
    }
  }
  return found;
}

/**
 * Warnings for one recipient and job post: shown next to the "To" field, never
 * blocking. A personal mailbox only warns when the job post names a company
 * (`company`, from the job's extraction or the student's own entry).
 */
export function scamWarnings({ recipient, jd, company }: { recipient?: string | null; jd: string; company?: string | null }): ScamWarning[] {
  const warnings: ScamWarning[] = [];
  const domain = recipient?.toLowerCase().split("@")[1];
  if (recipient && domain && company?.trim() && isFreeMailAddress(recipient)) {
    warnings.push({
      kind: "freeMail",
      domain,
      company: company.trim(),
      message: `This is a personal email address (${domain}), but the job post is from ${company.trim()}. Companies usually hire from their own email domain. Check the company's website before you send your details.`,
    });
  }
  const fees = feeMentions(jd);
  if (fees.length > 0) {
    warnings.push({
      kind: "fee",
      found: fees[0]!,
      message: `This job post asks for money ("${fees[0]}"). Genuine employers don't charge you to apply or to join. Don't pay anything.`,
    });
  }
  return warnings;
}
