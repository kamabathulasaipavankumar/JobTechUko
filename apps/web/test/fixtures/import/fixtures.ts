/**
 * Synthetic import fixtures, generated in code (no binary files in the repo):
 * a one-column PDF, a two-column PDF, a scanned (image-only) PDF, a 6-page PDF,
 * a DOCX, a fake ".pdf" that is really a PNG, an old .doc header, and zips for
 * the zip-bomb guard. Used by the unit tests and by e2e (uploaded as buffers).
 *
 * NEVER add a real person's resume here, or anywhere in the repo. All names and contact data are fictional.
 */
import { sampleResumeText } from "@jobtechuko/shared";
import { deflateRawSync } from "node:zlib";

/* ------------------------------------------------------------------ PDFs */

type PdfText = { smallCaps?: boolean; bold?: boolean; bullet?: boolean; color?: string; rule?: boolean; x: number; y: number; text: string; size?: number };
/**
 * `fonts`: BaseFont names (not embedded; pdf.js reports the name), e.g. a
 * subset-style "ABCDEF+Lato-Regular". `bullet` draws "• " in the bullet font
 * before the text, as Word and Google Docs exports often do.
 */
type PdfPage = { serif?: boolean; texts?: PdfText[]; image?: boolean; fonts?: { body?: string; bold?: string; bullet?: string } };

/** WinAnsi bytes for the standard Helvetica font. */
const WIN_ANSI: Record<string, number> = { "–": 0x96, "—": 0x97, "•": 0x95, "·": 0xb7, "‘": 0x91, "’": 0x92, "“": 0x93, "”": 0x94 };
function hexWinAnsi(text: string): string {
  return [...text]
    .map((ch) => {
      const code = WIN_ANSI[ch] ?? (ch.charCodeAt(0) < 256 ? ch.charCodeAt(0) : 0x3f);
      return code.toString(16).padStart(2, "0");
    })
    .join("");
}

/** A minimal, valid PDF (Helvetica text, optional full-page grey image) with a correct xref table. */
export function buildPdf(pages: PdfPage[]): Uint8Array {
  const objects: string[] = [];
  const add = (body: string) => objects.push(body); // the new length = the 1-based object number
  const catalog = add("");
  const pagesObj = add("");
  const font = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  const bold = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
  const serif = add("<< /Type /Font /Subtype /Type1 /BaseFont /Times-Roman /Encoding /WinAnsiEncoding >>");
  const imgSize = 16;
  const pixels = "80".repeat(imgSize * imgSize);
  const image = add(
    `<< /Type /XObject /Subtype /Image /Width ${imgSize} /Height ${imgSize} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /ASCIIHexDecode /Length ${pixels.length + 1} >>\nstream\n${pixels}>\nendstream`,
  );
  const named = (name: string) => add(`<< /Type /Font /Subtype /Type1 /BaseFont /${name} /Encoding /WinAnsiEncoding >>`);
  const kids: number[] = [];
  for (const page of pages) {
    const fonts = {
      body: page.fonts?.body ? named(page.fonts.body) : page.serif ? serif : font,
      bold: page.fonts?.bold ? named(page.fonts.bold) : bold,
      bullet: page.fonts?.bullet ? named(page.fonts.bullet) : font,
    };
    const ops = [
      page.image ? "q 595 0 0 842 0 0 cm /Im1 Do Q" : "",
      ...(page.texts ?? []).map(t => {
        const font = t.bold ? "F2" : "F1";
        const text = t.smallCaps
          ? t.text.split(" ").map(word =>
            `/F1 13 Tf <${hexWinAnsi(word[0]!)}> Tj /F1 10 Tf <${hexWinAnsi(word.slice(1).toUpperCase())}> Tj`
          ).join(" <20> Tj ")
          : `${t.bullet ? `/F3 ${t.size ?? 9} Tf <${hexWinAnsi("• ")}> Tj ` : ""}/${font} ${t.size ?? 9} Tf <${hexWinAnsi(t.text)}> Tj`;
        const rule = t.rule ? `40 ${t.y - 3} m 555 ${t.y - 3} l S` : "";
        return `${t.color ?? "0 0 0"} rg BT ${t.x} ${t.y} Td ${text} ET ${rule}`;
      }),
    ]
      .filter(Boolean)
      .join("\n");
    const content = add(`<< /Length ${ops.length} >>\nstream\n${ops}\nendstream`);
    kids.push(
      add(
        `<< /Type /Page /Parent ${pagesObj} 0 R /MediaBox [0 0 595 842] /Contents ${content} 0 R /Resources << /Font << /F1 ${fonts.body} 0 R /F2 ${fonts.bold} 0 R /F3 ${fonts.bullet} 0 R >> /XObject << /Im1 ${image} 0 R >> >> >>`,
      ),
    );
  }
  objects[catalog - 1] = `<< /Type /Catalog /Pages ${pagesObj} 0 R >>`;
  objects[pagesObj - 1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(" ")}] /Count ${kids.length} >>`;

  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  out += offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("");
  out += `trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Uint8Array.from(out, (c) => c.charCodeAt(0) & 0xff);
}

/** Wrap long lines at word boundaries (Helvetica 9 pt fits ~110 characters on A4 with margins). */
function wrap(line: string, width = 105): string[] {
  if (line.length <= width) return [line];
  const out: string[] = [];
  let current = "";
  for (const word of line.split(" ")) {
    if ((current + " " + word).trim().length > width) {
      out.push(current);
      current = word;
    } else current = (current + " " + word).trim();
  }
  return current ? [...out, current] : out;
}

const resumeLines = (text = sampleResumeText) => text.trim().split("\n").flatMap((l) => (l ? wrap(l) : [""]));

/** One column, one line per text line: extracts to (almost) exactly sampleResumeText. */
export function oneColumnPdf(source = sampleResumeText): Uint8Array {
  const texts = resumeLines(source).map((text, i) => ({ x: 40, y: 800 - i * 13, text })).filter((t) => t.text);
  return buildPdf([{ texts }]);
}

/** Different from the built-in phone and date formats, to catch silent reformatting. */
export function fidelityPdf(): Uint8Array {
  return oneColumnPdf(sampleResumeText
    .replace("+91 98765 43210", "+91-9876543210")
    .replace("May 2025 – Jul 2025", "May 2025 to July 2025"));
}

/** Two columns written row by row (left then right at each height), as many design tools do. */
export function twoColumnPdf(): Uint8Array {
  const lines = sampleResumeText.trim().split("\n");
  const split = lines.indexOf("EXPERIENCE");
  const left = lines.slice(0, split).filter(Boolean);
  const right = lines.slice(split).filter(Boolean);
  const texts: PdfText[] = [];
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const y = 800 - i * 13;
    if (left[i]) texts.push({ x: 30, y, text: left[i]!.slice(0, 48), size: 8 });
    if (right[i]) texts.push({ x: 300, y, text: right[i]!.slice(0, 55), size: 8 });
  }
  return buildPdf([{ texts }]);
}

/** A scanned resume: one page that is only an image, with no text layer. */
export function scannedPdf(): Uint8Array {
  return buildPdf([{ image: true }]);
}

/** Over the page limit (5). */
export function sixPagePdf(): Uint8Array {
  return buildPdf(Array.from({ length: 6 }, () => ({ texts: resumeLines().slice(0, 20).map((text, i) => ({ x: 40, y: 800 - i * 13, text })) })));
}

/* ------------------------------------------------------- images and .doc */

/** A real 1×1 PNG: uploaded with a ".pdf" name, it must still be rejected as an image. */
export function pngBytes(): Uint8Array {
  return Uint8Array.from(
    Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64"),
  );
}

/** The OLE2 header of a legacy Word .doc file, padded. */
export function oldDocBytes(): Uint8Array {
  const bytes = new Uint8Array(2048);
  bytes.set([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
  return bytes;
}

/* ------------------------------------------------------------------ zips */

type ZipEntry = { name: string; data: Uint8Array; method?: 0 | 8; declaredSize?: number };

/** A minimal zip writer (CRC left at 0; the guard doesn't check it). */
export function buildZip(entries: ZipEntry[]): Uint8Array {
  const chunks: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const entry of entries) {
    const method = entry.method ?? 8;
    const body = method === 8 ? deflateRawSync(entry.data) : Buffer.from(entry.data);
    const name = Buffer.from(entry.name);
    const size = entry.declaredSize ?? entry.data.length;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(size, 22);
    local.writeUInt16LE(name.length, 26);
    const cdh = Buffer.alloc(46);
    cdh.writeUInt32LE(0x02014b50, 0);
    cdh.writeUInt16LE(20, 4);
    cdh.writeUInt16LE(20, 6);
    cdh.writeUInt16LE(method, 10);
    cdh.writeUInt32LE(body.length, 20);
    cdh.writeUInt32LE(size, 24);
    cdh.writeUInt16LE(name.length, 28);
    cdh.writeUInt32LE(offset, 42);
    chunks.push(local, name, body);
    central.push(cdh, name);
    offset += local.length + name.length + body.length;
  }
  const cd = Buffer.concat(central);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cd.length, 12);
  eocd.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...chunks, cd, eocd]));
}

/** Declares 1 KB for word/document.xml but inflates to 5 MB: a lying "zip bomb". */
export function lyingZipBomb(): Uint8Array {
  return buildZip([{ name: "word/document.xml", data: new Uint8Array(5 * 1024 * 1024), declaredSize: 1024 }]);
}

/** Declares more than the total limit. */
export function hugeDeclaredZip(): Uint8Array {
  return buildZip([
    { name: "word/document.xml", data: new Uint8Array(10), declaredSize: 9 * 1024 * 1024 },
    { name: "word/media/a.bin", data: new Uint8Array(10), declaredSize: 9 * 1024 * 1024 },
    { name: "word/media/b.bin", data: new Uint8Array(10), declaredSize: 9 * 1024 * 1024 },
  ]);
}

/** A zip that isn't a Word document. */
export function plainZip(): Uint8Array {
  return buildZip([{ name: "notes.txt", data: new TextEncoder().encode("hello") }]);
}

/* ------------------------------------------------------------------ DOCX */

/** A real DOCX (made with the `docx` package), one paragraph per line of sampleResumeText. */
export async function resumeDocx(): Promise<Uint8Array> {
  const { Document, Packer, Paragraph, TextRun } = await import("docx");
  const doc = new Document({
    sections: [
      {
        children: sampleResumeText
          .trim()
          .split("\n")
          .map((line) => new Paragraph({ children: [new TextRun(line)] })),
      },
    ],
  });
  return new Uint8Array(await Packer.toBuffer(doc));
}

/** Synthetic campus and experienced layouts, never based on an uploaded file. */
export function layoutPdf(kind: "campus" | "experienced" | "mixed" | "numeric") {
  const campus = kind === "campus";
  const date = campus ? "Aug 2024 – May 2025" : kind === "numeric" ? "08/2024 – 05/2025" : "2024 – 2025";
  const heading = (text: string, y: number): PdfText => ({
    text: campus || (kind === "mixed" && y < 650) ? text : text.toUpperCase(),
    x: 40, y, size: 12, bold: true, color: campus ? "0 0 0" : "0.12 0.23 0.54", rule: campus,
  });
  const line = (text: string, y: number, x = 40) => ({ x, y, text });
  return buildPdf([{ serif: kind === "numeric", texts: [
    { ...line("Demo Student", 800, campus ? 240 : 40), size: 18, bold: true },
    ...(kind === "numeric" ? [
      line("demo@example.test", 775), line("+91-0000000000", 775, 155),
      line("Bengaluru, India", 775, 260), line("github.com/demo", 775, 380),
    ] : [line(campus ? "+91-0000000000 | demo@example.test | Bengaluru, India | github.com/demo" :
      "demo@example.test · +91-0000000000 · Bengaluru, India · github.com/demo", 775, campus ? 150 : 40)]),
    heading("Summary", 740),
    line("Computer science student building software for a fictional university placement cell.", 720),
    line("Enjoys writing unit tests, reviewing changes with teammates and documenting releases.", 705),
    heading("Technical Skills", 680),
    line(campus ? "Languages: Java, Python, SQL" : "Java, Python, SQL", 660),
    heading("Professional Experience", 630),
    ...(campus ? [line("Example Labs", 610), line("Bengaluru, India", 610, 480),
      line("Software Engineer Intern", 595), line(date, 595, 460)] :
      [line("Software Engineer — Example Labs · " + date, 610)]),
    line("Built a student portal that lists internships and tracks applications for a sample class.", 570),
    heading("Academic Projects", 540),
    line(campus ? "Student Portal | Java, SQL" : "Student Portal", 520),
    line(campus ? "Added search and filters for open roles." : "Tech: Java, SQL", 505),
    heading("Education", 475),
    line("Master of Business Administration (MBA) — Example University", 450),
  ] }]);
}

/** Jake-style single-column student CV. Small caps use two sizes on one baseline. */
/**
 * A Word-style export: body text in `body` (e.g. "ABCDEF+Lato-Regular"), every
 * bullet glyph in another font (Calibri), month dates in Experience and
 * Projects ("Nov 2025 – Present") and year-only ranges in Education and
 * Certifications ("2021 – 2023"). `months` swaps one project's date to the
 * numeric "05/2025" style, a real conflict.
 */
export function wordExportPdf({ body = "ABCDEF+Lato-Regular", bold = "ABCDEF+Lato-Bold", bullet = "GHIJKL+Calibri", numericProject = false } = {}) {
  const line = (text: string, y: number, x = 40) => ({ x, y, text });
  const point = (text: string, y: number) => ({ ...line(text, y, 48), bullet: true });
  const heading = (text: string, y: number) => ({ ...line(text, y), bold: true, size: 11 });
  return buildPdf([{ fonts: { body, bold, bullet }, texts: [
    { ...line("Demo Student", 800), bold: true, size: 18 },
    line("demo@example.test | +91-0000000000 | Pune, Maharashtra", 782),
    heading("Experience", 750),
    line("Software Developer Intern — Example Systems", 732), line("Nov 2025 – Present", 732, 470),
    point("Built synthetic order screens for a demo warehouse dashboard", 716),
    point("Wrote unit tests for the fictional billing service", 702),
    point("Fixed layout bugs reported by the demo support team", 688),
    heading("Projects", 660),
    line("Campus Planner", 642), line(numericProject ? "05/2025 – 07/2025" : "May 2025 – Jul 2025", 642, 455),
    point("Tracked workshop schedules for a fictional student club", 626),
    point("Added reminders for synthetic placement drives", 612),
    heading("Education", 584),
    line("Example Institute of Technology, B.Tech Computer Science", 566), line("2021 – 2023", 566, 490),
    line("Example Junior College, Class XII", 550), line("2019 – 2021", 550, 490),
    heading("Certifications", 522),
    line("Example Cloud Foundations", 504), line("2024", 504, 520),
  ] }]);
}

export function jakeStylePdf() {
  const line = (text: string, y: number, x = 40) => ({ x, y, text });
  const section = (text: string, y: number) => ({ ...line(text, y), smallCaps: true, rule: true });
  return buildPdf([{ serif: true, texts: [
    { ...line("Demo Student", 800, 238), size: 20 },
    line("+91-0000000000 | demo@example.test | github.com/demo", 775, 195),
    section("Education", 735),
    line("Example Institute of Technology", 712), line("Bengaluru, India", 712, 480),
    line("Bachelor of Technology in Computer Science", 696), line("Aug 2022 – May 2026", 696, 460),
    section("Experience", 660),
    line("Software Engineering Intern", 637), line("Jun 2025 – Aug 2025", 637, 460),
    line("Fictional Campus Labs", 621), line("Remote", 621, 510),
    line("Built a placement calendar that tracks mock interviews and helps students plan weekly practice sessions.", 604),
    section("Projects", 560),
    line("Campus Calendar | Python, PostgreSQL", 537), line("Jan 2025 – May 2025", 537, 460),
    line("Added reminders and a search feature for student workshops using synthetic schedules.", 520),
    section("Technical Skills", 480),
    line("Languages: Python, Java, SQL", 457),
    line("Developer Tools: Git, Docker", 441),
  ] }]);
}
