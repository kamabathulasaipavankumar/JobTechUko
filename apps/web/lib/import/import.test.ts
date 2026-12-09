import { RESUME_UPLOAD_MAX_BYTES, looksScanned, normalizeExtractedText, sampleResumeText } from "@jobtechuko/shared";
import { describe, expect, it } from "vitest";
import {
  buildPdf,
  hugeDeclaredZip,
  lyingZipBomb,
  oldDocBytes,
  oneColumnPdf,
  plainZip,
  pngBytes,
  resumeDocx,
  scannedPdf,
  sixPagePdf,
  twoColumnPdf,
} from "@/test/fixtures/import/fixtures";
import { IMPORT_ERROR_MESSAGE, IMPORT_ERROR_STATUS, ImportFileError } from "./errors";
import { extractResumeText, withTimeout } from "./extract";
import { sniffResumeFile } from "./sniff";
import { checkDocxZip } from "./zip-guard";

const codeOf = async (work: Promise<unknown>) => {
  try {
    await work;
    return "ok";
  } catch (error) {
    return error instanceof ImportFileError ? error.code : `other:${String(error)}`;
  }
};

describe("sniffResumeFile (magic bytes, never the name)", () => {
  it("recognises PDFs, zips, old .doc files and images", async () => {
    expect(sniffResumeFile(oneColumnPdf())).toBe("pdf");
    expect(sniffResumeFile(await resumeDocx())).toBe("zip");
    expect(sniffResumeFile(oldDocBytes())).toBe("old_doc");
    expect(sniffResumeFile(pngBytes())).toBe("image");
    expect(sniffResumeFile(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]))).toBe("image");
    expect(sniffResumeFile(new TextEncoder().encode("just some text"))).toBe("unknown");
  });
});

describe("checkDocxZip (zip-bomb guard)", () => {
  it("accepts a real DOCX", async () => {
    const docx = await resumeDocx();
    expect(() => checkDocxZip(docx)).not.toThrow();
  });

  it("rejects an archive whose entry inflates past its declared size, before mammoth runs", () => {
    expect(() => checkDocxZip(lyingZipBomb())).toThrow(expect.objectContaining({ code: "unsafe_file" }));
  });

  it("rejects archives that declare too much data", () => {
    expect(() => checkDocxZip(hugeDeclaredZip())).toThrow(expect.objectContaining({ code: "unsafe_file" }));
  });

  it("rejects zips that aren't Word documents", () => {
    expect(() => checkDocxZip(plainZip())).toThrow(expect.objectContaining({ code: "unsupported_type" }));
  });
});

describe("extractResumeText", () => {
  it("reads a one-column PDF line by line", async () => {
    const { kind, text, pages } = await extractResumeText(oneColumnPdf());
    expect(kind).toBe("pdf");
    expect(pages).toBe(1);
    const clean = normalizeExtractedText(text);
    for (const line of ["Ananya Iyer", "EDUCATION", "PSG College of Technology", "Aug 2022 – May 2026 · CGPA 8.6/10", "• Used by 400+ students across two batches."]) {
      expect(clean, line).toContain(line);
    }
    expect(looksScanned(clean, pages)).toBe(false);
  });

  it("reads a two-column PDF (the text is there, even if lines interleave)", async () => {
    const clean = normalizeExtractedText((await extractResumeText(twoColumnPdf())).text);
    for (const word of ["Ananya Iyer", "EDUCATION", "EXPERIENCE", "PROJECTS", "CampusConnect"]) expect(clean).toContain(word);
  });

  it("reads a DOCX", async () => {
    const { kind, text } = await extractResumeText(await resumeDocx());
    expect(kind).toBe("docx");
    const clean = normalizeExtractedText(text);
    expect(clean).toContain("Ananya Iyer");
    expect(clean).toContain("Kendriya Vidyalaya, Coimbatore");
    expect(looksScanned(clean)).toBe(false);
  });

  it("finds no text in a scanned (image-only) PDF, so it's caught before any quota", async () => {
    const { text, pages } = await extractResumeText(scannedPdf());
    expect(looksScanned(normalizeExtractedText(text), pages)).toBe(true);
  });

  it("rejects more than 5 pages, images named .pdf, old .doc files, damaged and empty files", async () => {
    expect(await codeOf(extractResumeText(sixPagePdf()))).toBe("too_many_pages");
    expect(await codeOf(extractResumeText(pngBytes()))).toBe("image");
    expect(await codeOf(extractResumeText(oldDocBytes()))).toBe("old_doc");
    expect(await codeOf(extractResumeText(lyingZipBomb()))).toBe("unsafe_file");
    expect(await codeOf(extractResumeText(new TextEncoder().encode("%PDF-1.4 garbage")))).toBe("unreadable");
    expect(await codeOf(extractResumeText(new Uint8Array()))).toBe("empty");
  });

  it("pulls link URLs from annotations only when they aren't in the text", async () => {
    // buildPdf has no annotations: the text is unchanged.
    const { text } = await extractResumeText(buildPdf([{ texts: [{ x: 40, y: 800, text: sampleResumeText.split("\n")[0]! }] }]));
    expect(text).not.toContain("Links:");
  });
});

describe("withTimeout", () => {
  it("rejects slow work with the given error", async () => {
    const slow = new Promise((resolve) => setTimeout(resolve, 200));
    expect(await codeOf(withTimeout(slow, 10, () => new ImportFileError("unreadable")))).toBe("unreadable");
    expect(await withTimeout(Promise.resolve(1), 10, () => new Error("x"))).toBe(1);
  });
});

describe("error messages", () => {
  it("has a message and a status for every code, and the 4 MB limit", () => {
    expect(RESUME_UPLOAD_MAX_BYTES).toBe(4 * 1024 * 1024);
    expect(IMPORT_ERROR_MESSAGE.too_large).toContain("4 MB");
    expect(IMPORT_ERROR_MESSAGE.scanned).toBe(
      "This looks like a scanned resume. Upload the original PDF/DOCX or paste the text instead.",
    );
    expect(Object.keys(IMPORT_ERROR_STATUS).sort()).toEqual(Object.keys(IMPORT_ERROR_MESSAGE).sort());
  });
});
