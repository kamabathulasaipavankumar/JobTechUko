import { getResolvedPDFJS, type getDocumentProxy } from "unpdf";

export type PdfDocument = Awaited<ReturnType<typeof getDocumentProxy>>;
type Page = Awaited<ReturnType<PdfDocument["getPage"]>>;
type Run = { x: number; end: number; y: number; size: number; text: string; font?: string; color?: string };
export type Row = Run & { width: number; parts: Run[]; rule: boolean };

// PDF.js text items provide geometry but omit paint. Match glyphs in content
// stream order, ignoring whitespace PDF.js synthesizes between words.
const compact = (text: string) => text.normalize("NFKC").replace(/\s/g, "");

async function readPage(page: Page) {
  const { OPS, Util } = await getResolvedPDFJS();
  const { width } = page.getViewport({ scale: 1 });
  const content = await page.getTextContent();
  const ops = await page.getOperatorList();
  if (page.rotate || content.items.length > 5000 || ops.fnArray.length > 50000) return;
  let state = { color: "#000000", matrix: [1, 0, 0, 1, 0, 0] };
  const stack: (typeof state)[] = [];
  const rules: number[] = [];
  const paints: string[] = [];
  let glyphs = "";
  for (const [i, op] of ops.fnArray.entries()) {
    const args = ops.argsArray[i];
    if (op === OPS.save || op === OPS.paintFormXObjectBegin) stack.push({ ...state });
    if (op === OPS.restore || op === OPS.paintFormXObjectEnd) state = stack.pop() ?? state;
    const matrix = op === OPS.transform ? args : op === OPS.paintFormXObjectBegin ? args[0] : null;
    if (matrix) state.matrix = Util.transform(state.matrix, matrix);
    if (op === OPS.setFillRGBColor) state.color = args[0];
    if (op === OPS.setFillColorN) state.color = "";
    if (op === OPS.showText) {
      for (const glyph of args[0]) {
        if (!glyph?.unicode) continue;
        const text = compact(glyph.unicode);
        glyphs += text;
        if (glyphs.length > 100000) return;
        for (let k = 0; k < text.length; k++) paints.push(state.color);
      }
    }
    // PDF.js constructPath carries the path bounds after the drawing opcode and points.
    if (op === OPS.constructPath && args[2] && args[0] !== OPS.endPath) {
      const [x, y, right, top] = args[2];
      const [a, b, c, d, , f] = state.matrix as [number, number, number, number, number, number];
      if (Math.abs(a * (right - x) + c * (top - y)) > width * 0.25 &&
          Math.abs(b * (right - x) + d * (top - y)) <= 2) rules.push(b * x + d * y + f);
    }
  }
  const runs: Run[] = [];
  let offset = 0;
  for (const item of content.items) {
    if (!("str" in item) || !item.str.trim()) continue;
    const token = compact(item.str);
    const index = glyphs.indexOf(token, offset);
    if (index >= 0) offset = index + token.length;
    const font = page.commonObjs.has(item.fontName) ? page.commonObjs.get(item.fontName)?.name : undefined;
    const x = item.transform[4];
    runs.push({ x, end: x + item.width, y: item.transform[5], size: item.height,
      text: item.str.trim(), font, color: paints[index] });
  }
  const groups: Run[][] = [];
  for (const run of runs.sort((a, b) => b.y - a.y)) {
    const last = groups.at(-1);
    if (last && Math.abs(last[0]!.y - run.y) <= 2) last.push(run);
    else groups.push([run]);
  }
  const rows: Row[] = groups.map(parts => {
    parts.sort((a, b) => a.x - b.x);
    const first = parts[0]!;
    const text = parts.map((part, i) => (i && part.x - parts[i - 1]!.end > 1 ? " " : "") + part.text).join("");
    return { ...first, parts, text, width, end: parts.at(-1)!.end, rule: rules.some(y => first.y - y >= 0 && first.y - y <= 9) };
  });
  return rows;
}

export async function pdfRows(pdf: PdfDocument) {
  const rows: Row[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await readPage(await pdf.getPage(i));
    if (!page) return;
    rows.push(...page);
  }
  return rows;
}
