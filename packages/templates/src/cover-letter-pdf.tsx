import { Document, Font, Page, Text, View, renderToBuffer } from "@react-pdf/renderer";
import type { CoverLetter, Resume } from "@jobtechuko/shared";
import { getDocumentProxy } from "unpdf";
import { letterForResume } from "./letter";
import { pdfFontFamily, pdfPageCount, registerResumeFont } from "./pdf";
import { MIN_BODY_PT, MIN_LINE_HEIGHT } from "./style";
import { getResumeSpec } from "./templates";

// Use the same loaded TTF and advances as react-pdf. Reserve the actual
// ascender/descender range for every line, including wrapped names.
async function metrics(fontFamily: string, fontWeight: number) {
  const face = { fontFamily, fontWeight };
  await Font.load(face);
  const font = Font.getFont(face).data!;
  return {
    lineHeight: Math.max(1.25, (font.ascent - font.descent + font.lineGap) / font.unitsPerEm + 0.08),
    width: (text: string, size: number) => font.layout(text).advanceWidth * size / font.unitsPerEm,
  };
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

export async function renderCoverLetterPdf(resume: Resume, draft: CoverLetter, company?: string | null, now = new Date()) {
  const spec = getResumeSpec(resume);
  const { header, paper, font } = spec;
  registerResumeFont(font.family);
  const letter = letterForResume(resume, draft, company, now);
  const [, ...sections] = letter.text.split("\n\n");
  const family = pdfFontFamily(font.family);
  const [bold, regular] = await Promise.all([metrics(family, 700), metrics(family, 400)]);
  const separator = header.contact === "separator" ? ` ${header.separator} ` : "   ";
  const body = Math.max(11, font.body);
  const sizes = [body, ...[11, 10, 9, MIN_BODY_PT].filter(size => size < body)];
  const candidates = [
    { size: body, gap: 14, spacing: Math.max(1.4, font.lineHeight), margin: 46 },
    ...sizes.map(size => ({ size, gap: 7, spacing: MIN_LINE_HEIGHT, margin: 34 })),
  ];
  for (const { size, gap, spacing, margin } of candidates) {
    const contactSize = Math.max(MIN_BODY_PT, Math.min(10, size));
    const rows = contactRows(letter.header.contacts, separator, 595.28 - margin * 2 - 2,
      text => regular.width(text, contactSize));
    if (!rows) continue;
    const pdf = await renderToBuffer(
      <Document language="en-IN">
        <Page size="A4" wrap style={{ padding: margin, color: paper.ink, fontFamily: family, fontSize: size }}>
          <View style={{ textAlign: header.align, paddingBottom: gap, borderBottomWidth: 1, borderBottomColor: paper.accent }}>
            <Text style={{ fontSize: header.nameSize, lineHeight: bold.lineHeight, fontWeight: 700, color: paper.accent }}>{letter.header.fullName}</Text>
            {rows.map((row, i) => (
              <Text key={i} style={{ fontSize: contactSize, lineHeight: regular.lineHeight, marginTop: i ? 0 : 4, color: paper.muted }}>
                {row.replaceAll(" ", "\u00a0")}
              </Text>
            ))}
          </View>
          {sections.map((part, index) => <Text key={index} style={{ marginTop: gap, fontSize: size, lineHeight: spacing }}>{part}</Text>)}
        </Page>
      </Document>,
    );
    if (await verify(pdf, letter.text, margin)) return { pdf, size, spacing };
  }
  return null;
}
