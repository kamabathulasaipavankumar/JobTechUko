import { inflateRawSync } from "node:zlib";
import { ImportFileError } from "./errors";

/**
 * DOCX files are zips. Before mammoth unzips anything, check the archive:
 * - it must contain word/document.xml (otherwise it isn't a Word document);
 * - at most 300 entries, at most 10 MB per entry and 20 MB in total;
 * - no ZIP64, encryption or unusual compression;
 * - every entry is actually inflated with a hard output limit, so a "zip bomb"
 *   that lies about its sizes is caught here (inflate stops at the limit)
 *   instead of filling memory inside mammoth.
 */
export const DOCX_MAX_ENTRIES = 300;
export const DOCX_MAX_ENTRY_BYTES = 10 * 1024 * 1024;
export const DOCX_MAX_TOTAL_BYTES = 20 * 1024 * 1024;

const EOCD_SIG = 0x06054b50;
const CDH_SIG = 0x02014b50;
const LFH_SIG = 0x04034b50;

export function checkDocxZip(bytes: Uint8Array): void {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const unsafe = () => new ImportFileError("unsafe_file");

  // End of central directory: in the last 22 + 65535 bytes.
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 65535); i--) {
    if (view.getUint32(i, true) === EOCD_SIG) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new ImportFileError("unreadable");

  const entries = view.getUint16(eocd + 10, true);
  const cdSize = view.getUint32(eocd + 12, true);
  const cdOffset = view.getUint32(eocd + 16, true);
  if (entries === 0xffff || cdOffset === 0xffffffff) throw unsafe(); // ZIP64
  if (entries > DOCX_MAX_ENTRIES) throw unsafe();
  if (cdOffset + cdSize > bytes.length) throw new ImportFileError("unreadable");

  let pos = cdOffset;
  let total = 0;
  let hasDocument = false;
  for (let n = 0; n < entries; n++) {
    if (pos + 46 > bytes.length || view.getUint32(pos, true) !== CDH_SIG) throw new ImportFileError("unreadable");
    const flags = view.getUint16(pos + 8, true);
    const method = view.getUint16(pos + 10, true);
    const compressed = view.getUint32(pos + 20, true);
    const declared = view.getUint32(pos + 24, true);
    const nameLen = view.getUint16(pos + 28, true);
    const extraLen = view.getUint16(pos + 30, true);
    const commentLen = view.getUint16(pos + 32, true);
    const localOffset = view.getUint32(pos + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(pos + 46, pos + 46 + nameLen));
    pos += 46 + nameLen + extraLen + commentLen;

    if (flags & 0x1) throw unsafe(); // encrypted
    if (compressed === 0xffffffff || declared === 0xffffffff) throw unsafe(); // ZIP64
    if (declared > DOCX_MAX_ENTRY_BYTES) throw unsafe();
    total += declared;
    if (total > DOCX_MAX_TOTAL_BYTES) throw unsafe();
    if (name === "word/document.xml") hasDocument = true;

    // Inflate for real, capped: catches archives whose declared sizes lie.
    if (localOffset + 30 > bytes.length || view.getUint32(localOffset, true) !== LFH_SIG) {
      throw new ImportFileError("unreadable");
    }
    const dataStart = localOffset + 30 + view.getUint16(localOffset + 26, true) + view.getUint16(localOffset + 28, true);
    const data = bytes.subarray(dataStart, dataStart + compressed);
    if (method === 8) {
      try {
        const out = inflateRawSync(data, { maxOutputLength: declared + 1 });
        if (out.length > declared) throw unsafe();
      } catch (error) {
        if (error instanceof ImportFileError) throw error;
        throw unsafe();
      }
    } else if (method !== 0) {
      throw unsafe();
    }
  }
  if (!hasDocument) throw new ImportFileError("unsupported_type");
}
