import { composeCoverLetter, fileNamePart, PDF_NAME_MAX, type CoverLetter, type Resume } from "@jobtechuko/shared";
import { getResumeSpec } from "./templates";

export function letterForResume(resume: Resume, draft: Pick<CoverLetter, "paragraphs">, company?: string | null, now = new Date()) {
  const { header } = getResumeSpec(resume);
  return composeCoverLetter(draft, resume, {
    now, company, order: header.contactOrder,
    separator: header.contact === "separator" ? ` ${header.separator} ` : "   ",
  });
}

export function letterFilename(name: string, company?: string | null, role?: string | null) {
  const base = [fileNamePart(name).slice(0, 40).replace(/_+$/, ""), "Cover_Letter", fileNamePart(company), fileNamePart(role)];
  return base.filter(Boolean).join("_").slice(0, PDF_NAME_MAX - 4).replace(/_+$/, "") + ".pdf";
}

export const LETTER_OVERFLOW = "Too long for one page — shorten a paragraph";
