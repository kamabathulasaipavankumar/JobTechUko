import { Document, Font, Page, Text, renderToBuffer } from "@react-pdf/renderer";
import type { CoverLetter, Resume } from "@jobtechuko/shared";
import { getDocumentProxy } from "unpdf";
import { letterForResume } from "./letter";
import { ATS_FEATURES, pdfFontFamily, pdfPageCount, registerResumeFont } from "./pdf";


const margin = 54; // 0.75 inch
const spacing = 1.15;

async function loadFamily(id: "carlito" | "arimo") {
  registerResumeFont(id);
  const fontFamily = pdfFontFamily(id);
  await Promise.all([400, 700].map(fontWeight => Font.load({ fontFamily, fontWeight })));
  return fontFamily;
}

function contactRows(items: string[], separator: string, width: number, measure: (text: string) => number) {
  const rows: string[] = [];
  let row = "";
  for (const item of items) {
    if (measure(item) > width) return null;
    const joined = row ? row + separator + item : item;
    if (!row || measure(joined) <= width) {
      row = joined;
      continue;
    }
    // Preserve the separator in selectable text even at the row boundary.
    const end = (row + separator).trimEnd();
    if (measure(end) <= width) {
      rows.push(end);
      row = item;
    } else {
      rows.push(row);
      row = separator.trimStart() + item;
      if (measure(row) > width) return null;
    }
  }
  if (row) rows.push(row);
  return rows;
}

const content = (text: string) => text.normalize("NFKC").replace(/\s/g, "");

async function verify(pdf: Buffer, expected: string, margin: number) {
  if (pdfPageCount(pdf) !== 1) return false;
  const doc = await getDocumentProxy(new Uint8Array(pdf));
  try {
    const page = await doc.getPage(1);
    const { width, height } = page.getViewport({ scale: 1 });
    const { items } = await page.getTextContent();
    let text = "";
    for (const item of items) {
      if (!("str" in item) || !item.str.trim()) continue;
      const x = item.transform[4], y = item.transform[5];
      if (x < margin - 1 || x + item.width > width - margin + 1 || y < margin - 1 || y > height - margin + 1) return false;
      text += item.str;
    }
    return content(text) === content(expected);
  } finally {
    await doc.cleanup();
  }
}

export async function renderCoverLetterPdf(resume: Resume, draft: CoverLetter, company?: string | null, now = new Date(), role?: string | null) {
  const letter = letterForResume(resume, draft, company, now, role);
  for (const id of ["carlito", "arimo"] as const) {
    let family: string;
    try {
      family = await loadFamily(id);
    } catch {
      if (id === "arimo") throw new Error("Letter fonts unavailable");
      continue;
    }
    const regular = Font.getFont({ fontFamily: family, fontWeight: 400 }).data!;
    // Carlito's header ink boxes can exceed the nominal line height.
    const headerSpacing = Math.max(spacing, (regular.ascent - regular.descent) / regular.unitsPerEm + 0.001);
    for (const size of [11, 10.5, 10]) {
      const rows = contactRows(letter.header.contacts, " | ", 595.28 - 2 * margin - 2,
        text => regular.layout(text, ATS_FEATURES).advanceWidth * size / regular.unitsPerEm);
      if (!rows) continue;
      const pdf = await renderToBuffer(
        <Document language="en-IN">
          <Page size="A4" wrap style={{ padding: margin, fontFeatureSettings: ATS_FEATURES, fontFamily: family, color: "#000000", backgroundColor: "#ffffff", textAlign: "left" }}>
            {letter.blocks.map((block, i) => (
              <Text key={i} style={{
                fontSize: block.kind === "name" ? 18 : block.kind === "subject" ? 11 : size,
                fontWeight: block.bold ? 700 : 400, marginTop: block.gap,
                lineHeight: ["name", "contacts"].includes(block.kind) ? headerSpacing : spacing,
              }}>{block.kind === "contacts" ? rows.join("\n").replaceAll(" ", "\u00a0") : block.text}</Text>
            ))}
          </Page>
        </Document>,
      );
      if (await verify(pdf, letter.text, margin)) return { pdf, size, spacing, rows, letter };
    }
  }
  return null;
}
