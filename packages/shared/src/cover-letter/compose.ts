import { displayUrl } from "../format/resume-format";
import type { ContactItem } from "../schemas/style";
import { letterField } from "./safety";
import { GREETING } from "../application-email/compose";
import { formatPhone } from "../format/contact";
import { importedPhone } from "../import/display";
import type { Resume } from "../schemas/resume";
import type { CoverLetter } from "./schema";

const indianDate = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata", day: "numeric", month: "long", year: "numeric",
});

export function coverLetterHeader(resume: Resume, linkId?: string | null, order: readonly ContactItem[] = ["phone", "email", "links"]) {
  const { fullName, phone, email, links } = resume.personal;
  const link = links.find(l => /^https?:\/\//i.test(l.url) && (linkId === undefined || l.id === linkId));
  const items = { phone: phone && (importedPhone(resume) ?? formatPhone(phone)), email, links: link && displayUrl(link.url), location: null };
  const contacts = order.map(key => items[key])
    .filter((value): value is string => Boolean(value));
  return { fullName, contacts };
}

// Call for each preview, copy or download. The editable paragraphs never contain the date or signature.
export function composeCoverLetter(
  letter: Pick<CoverLetter, "paragraphs">,
  resume: Resume,
  { company, linkId, order, separator = " | ", now = new Date() }: { company?: string | null; linkId?: string | null; order?: readonly ContactItem[]; separator?: string; now?: Date } = {},
) {
  const header = coverLetterHeader(resume, linkId, order);
  const date = indianDate.format(now);
  const employer = letterField(company);
  const recipient = employer ? ["Hiring Manager", employer] : [];
  const signOff = ["Sincerely,", header.fullName];
  const text = [
    [header.fullName, header.contacts.join(separator)].filter(Boolean).join("\n"),
    [date, ...recipient].join("\n"),
    GREETING,
    ...letter.paragraphs,
    signOff.join("\n"),
  ].join("\n\n");
  return { header, date, recipient, greeting: GREETING, paragraphs: letter.paragraphs, signOff, text };
}
