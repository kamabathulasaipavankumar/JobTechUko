import { detectLayout, type Detection } from "./layout";
import { IMPORT_MAX_PDF_PAGES, looksScanned, normalizeExtractedText } from "@jobtechuko/shared";
import mammoth from "mammoth";
import { extractLinks, extractText, getDocumentProxy } from "unpdf";
import { ImportFileError } from "./errors";
import { sniffResumeFile } from "./sniff";
import { checkDocxZip } from "./zip-guard";

/**
 * Text from an uploaded resume, in memory only: the bytes are never written to
 * disk, Storage or logs. Server-only (ESLint keeps unpdf and mammoth out of
 * client code). Every failure is an ImportFileError, raised before any quota
 * is reserved.
 */

export const EXTRACT_TIMEOUT_MS = 10_000;

export async function withTimeout<T>(work: Promise<T>, ms: number, onTimeout: () => Error): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(onTimeout()), ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

export type Extracted = { kind: "pdf" | "docx"; text: string; pages: number; layout: Detection };

export async function extractResumeText(bytes: Uint8Array, timeoutMs = EXTRACT_TIMEOUT_MS): Promise<Extracted> {
  if (bytes.length === 0) throw new ImportFileError("empty");
  const type = sniffResumeFile(bytes);
  if (type === "old_doc") throw new ImportFileError("old_doc");
  if (type === "image") throw new ImportFileError("image");
  if (type === "unknown") throw new ImportFileError("unsupported_type");
  const timeout = () => new ImportFileError("unreadable");
  return type === "pdf" ? withTimeout(extractPdf(bytes), timeoutMs, timeout) : withTimeout(extractDocx(bytes), timeoutMs, timeout);
}

async function extractPdf(bytes: Uint8Array): Promise<Extracted> {
  let pdf: Awaited<ReturnType<typeof getDocumentProxy>>;
  try {
    // pdf.js may detach the buffer it's given: pass a copy.
    pdf = await getDocumentProxy(bytes.slice(), { fontExtraProperties: true });
  } catch {
    // Damaged or password-protected.
    throw new ImportFileError("unreadable");
  }
  try {
    if (pdf.numPages > IMPORT_MAX_PDF_PAGES) throw new ImportFileError("too_many_pages");
    const { text } = await extractText(pdf, { mergePages: true });
    // Canva-style PDFs often show "LinkedIn" as text with the URL only in a link annotation.
    let links: string[] = [];
    try {
      links = (await extractLinks(pdf)).links.flat();
    } catch {
      links = [];
    }
    const missing = [...new Set(links)].filter((url) => /^https?:\/\//i.test(url) && !text.includes(url.replace(/^https?:\/\/(www\.)?/i, "")));
    const source = missing.length ? `${text}\n\nLinks: ${missing.join(" ")}` : text;
    const layout: Detection = looksScanned(normalizeExtractedText(source), pdf.numPages)
      ? { reason: "scanned" }
      : await detectLayout(pdf);
    return { kind: "pdf", text: source, pages: pdf.numPages, layout };
  } catch (error) {
    if (error instanceof ImportFileError) throw error;
    throw new ImportFileError("unreadable");
  } finally {
    // Free pdf.js memory where the build supports it.
    const disposable = pdf as unknown as { destroy?: () => Promise<void>; cleanup?: () => Promise<void> };
    await (disposable.destroy ?? disposable.cleanup)?.call(pdf).catch(() => undefined);
  }
}

async function extractDocx(bytes: Uint8Array): Promise<Extracted> {
  checkDocxZip(bytes);
  try {
    const { value } = await mammoth.extractRawText({ buffer: Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength) });
    // Word has no fixed pages; ~3,000 characters per page keeps the scanned check fair.
    return { kind: "docx", layout: { reason: "docx" }, text: value, pages: Math.max(1, Math.ceil(value.length / 3000)) };
  } catch {
    throw new ImportFileError("unreadable");
  }
}
