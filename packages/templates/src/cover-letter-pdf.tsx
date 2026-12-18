import { Document, Page, Text, View, renderToBuffer } from "@react-pdf/renderer";
import type { CoverLetter, Resume } from "@jobtechuko/shared";
import { getDocumentProxy } from "unpdf";
import { letterForResume } from "./letter";
import { pdfFontFamily, pdfPageCount, registerResumeFont } from "./pdf";
import { MIN_BODY_PT, MIN_LINE_HEIGHT } from "./style";
import { getResumeSpec } from "./templates";

// No auto-hyphenation in the resume renderer. Break long URLs without adding
// punctuation. Check the final embedded glyphs rather than guessing from word count.
const wrap = (text: string, limit = 38) => text.replace(new RegExp(`(\\S{${limit}})(?=\\S)`, "gu"), "$1\n");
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
  const [top, ...sections] = letter.text.split("\n\n");
  const [name, contacts] = top!.split("\n");
  const body = Math.max(11, font.body);
  const sizes = [body, ...[11, 10, 9, MIN_BODY_PT].filter(size => size < body)];
  const candidates = [
    { size: body, gap: 14, spacing: Math.max(1.4, font.lineHeight), margin: 46 },
    ...sizes.map(size => ({ size, gap: 7, spacing: MIN_LINE_HEIGHT, margin: 34 })),
  ];
  for (const { size, gap, spacing, margin } of candidates) {
    const pdf = await renderToBuffer(
      <Document language="en-IN">
        <Page size="A4" wrap style={{ padding: margin, color: paper.ink, fontFamily: pdfFontFamily(font.family), fontSize: size, lineHeight: spacing }}>
          <View style={{ textAlign: header.align, paddingBottom: gap, borderBottomWidth: 1, borderBottomColor: paper.accent }}>
            <Text style={{ fontSize: Math.min(20, header.nameSize), fontWeight: 700, color: paper.accent }}>{wrap(name!, 23)}</Text>
            {contacts && <Text style={{ fontSize: Math.max(MIN_BODY_PT, Math.min(10, size)), color: paper.muted }}>{wrap(contacts)}</Text>}
          </View>
          {sections.map((part, index) => <Text key={index} style={{ marginTop: gap }}>{wrap(part)}</Text>)}
        </Page>
      </Document>,
    );
    if (await verify(pdf, letter.text, margin)) return { pdf, size, spacing };
  }
  return null;
}
