/**
 * File type by magic bytes, never by the file name or the browser's MIME type.
 * A ".pdf" that is really a photo is caught here, before anything else runs.
 */
export type SniffedType = "pdf" | "zip" | "old_doc" | "image" | "unknown";

const startsWith = (bytes: Uint8Array, sig: readonly number[], offset = 0) =>
  sig.every((b, i) => bytes[offset + i] === b);
const ascii = (bytes: Uint8Array, start: number, end: number) =>
  String.fromCharCode(...bytes.subarray(start, Math.min(end, bytes.length)));

export function sniffResumeFile(bytes: Uint8Array): SniffedType {
  // PDF readers accept junk before the header, within the first 1 KB.
  if (ascii(bytes, 0, 1024).includes("%PDF-")) return "pdf";
  if (startsWith(bytes, [0x50, 0x4b, 0x03, 0x04])) return "zip"; // DOCX is a zip; zip-guard checks the rest
  if (startsWith(bytes, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) return "old_doc"; // OLE2: .doc
  if (
    startsWith(bytes, [0x89, 0x50, 0x4e, 0x47]) || // PNG
    startsWith(bytes, [0xff, 0xd8, 0xff]) || // JPEG
    ascii(bytes, 0, 4) === "GIF8" ||
    (ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 12) === "WEBP") ||
    /^ftyp(heic|heix|hevc|mif1|msf1|avif)$/.test(ascii(bytes, 4, 12)) || // HEIC / AVIF (phone photos)
    startsWith(bytes, [0x49, 0x49, 0x2a, 0x00]) ||
    startsWith(bytes, [0x4d, 0x4d, 0x00, 0x2a]) || // TIFF
    ascii(bytes, 0, 2) === "BM"
  ) {
    return "image";
  }
  return "unknown";
}
