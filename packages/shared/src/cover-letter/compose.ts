import { displayUrl } from "../format/resume-format";
import { letterField } from "./safety";
import { GREETING } from "../application-email/compose";
import { formatPhone } from "../format/contact";
import { importedPhone } from "../import/display";
import type { Resume } from "../schemas/resume";
import type { CoverLetter } from "./schema";

const indianDate = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata", day: "numeric", month: "long", year: "numeric",
});

export function coverLetterHeader(resume: Resume) {
  const { fullName, phone, email, links, city, state } = resume.personal;
  const link = links.find(l => /^https?:\/\/(?:[\w-]+\.)*linkedin\.com(?:\/|$)/i.test(l.url));
  const contacts = [email, phone && (importedPhone(resume) ?? formatPhone(phone)),
    link && displayUrl(link.url), [city, state].filter(Boolean).join(", ")]
    .filter((value): value is string => Boolean(value));
  return { fullName, contacts };
}

// One ordered set of paragraphs for plain text, Word and PDF. The subject and
// contact block belong to the export, never to the editable stored draft.
export function composeCoverLetter(
  letter: Pick<CoverLetter, "paragraphs">,
  resume: Resume,
  { company, role, now = new Date() }: { company?: string | null; role?: string | null; now?: Date } = {},
) {
  const header = coverLetterHeader(resume);
  const date = indianDate.format(now);
  const employer = letterField(company);
  const recipient = employer ? ["Hiring Manager", employer] : ["Hiring Manager"];
  const subject = "Subject: Application for " + (letterField(role) ?? "the advertised position");
  const signOff = ["Sincerely,", header.fullName];
  const blocks = [
    { kind: "name", text: header.fullName },
    ...(header.contacts.length ? [{ kind: "contacts", text: header.contacts.join(" | ") }] : []),
    { kind: "date", text: date },
    ...recipient.map(text => ({ kind: "recipient", text })),
    { kind: "subject", text: subject },
    { kind: "greeting", text: GREETING },
    ...letter.paragraphs.map(text => ({ kind: "body", text })),
    ...signOff.map(text => ({ kind: "closing", text })),
  ].map((block, i, all) => ({
    ...block,
    gap: i === 0 || block.kind === "contacts" || (["closing", "recipient"].includes(block.kind) && all[i-1]?.kind === block.kind) ? 0 : 8,
    bold: block.kind === "name" || block.kind === "subject",
  }));
  const text = blocks.map((block, i) => (i === 0 ? "" : block.gap ? "\n\n" : "\n") + block.text).join("");
  return { header, date, recipient, subject, greeting: GREETING, paragraphs: letter.paragraphs, signOff, blocks, text };
}
