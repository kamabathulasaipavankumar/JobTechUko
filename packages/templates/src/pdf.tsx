import { Document, Font, Link, Page, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { PRODUCT_NAME, type Resume, type ResumeFontId } from "@jobtechuko/shared";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ResumeDocument, blockCount, splitPages, type PageBreaks } from "./document";
import type { Primitives } from "./primitives";
import { getResumeFont } from "./fonts";
import { getResumeSpec } from "./templates";

/**
 * PDF entry (`@jobtechuko/templates/pdf`, server only). Renders the same
 * `ResumeDocument` as the HTML preview through react-pdf primitives:
 * selectable text, clickable links, embedded TTF fonts, A4.
 */

/** react-pdf family name of a resume font. */
export function pdfFontFamily(id: ResumeFontId): string {
  return `${PRODUCT_NAME}-${id}`;
}

/**
 * packages/templates/fonts, wherever this code runs: next to the source (tests),
 * or relative to the Next.js app's working directory (dev, `next start`, and
 * serverless, where `outputFileTracingIncludes` ships the folder).
 */
function fontDir(): string {
  const here = (() => {
    try {
      return path.join(path.dirname(fileURLToPath(import.meta.url)), "../fonts");
    } catch {
      return undefined;
    }
  })();
  const candidates = [
    process.env.RESUMORA_FONT_DIR,
    here,
    path.join(process.cwd(), "../../packages/templates/fonts"),
    path.join(process.cwd(), "packages/templates/fonts"),
    path.join(process.cwd(), "node_modules/@jobtechuko/templates/fonts"),
  ];
  const marker = path.join("plus-jakarta-sans", "PlusJakartaSans-Regular.ttf");
  // turbopackIgnore: these dynamic paths would otherwise make Next trace the whole
  // project into the server bundle; the fonts are shipped explicitly through
  // `outputFileTracingIncludes` in apps/web/next.config.ts.
  for (const dir of candidates) {
    if (dir && existsSync(/*turbopackIgnore: true*/ path.join(/*turbopackIgnore: true*/ dir, marker))) return dir;
  }
  throw new Error(`Resume fonts not found (looked in: ${candidates.filter(Boolean).join(", ")})`);
}

const registered = new Set<ResumeFontId>();
let hyphenationOff = false;

/**
 * Registers ONE font's files with react-pdf, the first time a PDF uses it
 * (lazily: a request never registers the other six). react-pdf reads a file
 * only when text is set in that face.
 */
export function registerResumeFont(id: ResumeFontId) {
  if (!hyphenationOff) {
    // No automatic hyphenation: wrap like the browser preview, and keep words whole for ATS text extraction.
    Font.registerHyphenationCallback((word) => [word]);
    hyphenationOff = true;
  }
  const font = getResumeFont(id);
  if (registered.has(font.id)) return;
  const dir = path.join(/*turbopackIgnore: true*/ fontDir(), font.dir);
  Font.register({
    family: pdfFontFamily(font.id),
    fonts: font.faces.map((f) => ({
      src: path.join(/*turbopackIgnore: true*/ dir, `${f.file}.ttf`),
      fontWeight: f.weight,
      fontStyle: f.italic ? "italic" : "normal",
    })),
  });
  registered.add(font.id);
}

/** Fonts registered so far in this process (tests: registration is lazy). */
export function registeredResumeFonts(): ResumeFontId[] {
  return [...registered];
}

// Some ATS readers take only one character per glyph, even with a valid ToUnicode map.
export const ATS_FEATURES = { liga: false, clig: false, dlig: false };

/** react-pdf primitives. Frozen: passed whole AND read by property (CLAUDE.md minifier rule). */
export const PDF_PRIMITIVES: Primitives = Object.freeze({
  Page: ({ style, font, children }) => (
    <Page size="A4" style={{ fontFamily: pdfFontFamily(font), fontFeatureSettings: ATS_FEATURES, ...style }}>
      {children}
    </Page>
  ),
  Box: ({ style, keepTogether, children }) => (
    <View style={style} wrap={keepTogether ? false : undefined}>
      {children}
    </View>
  ),
  Text: ({ style, children }) => <Text style={style}>{children}</Text>,
  Span: ({ style, children }) => <Text style={style}>{children}</Text>,
  Link: ({ href, style, children }) => (
    <Link src={href} style={{ textDecoration: "none", ...style }}>
      {children}
    </Link>
  ),
  List: ({ style, children }) => <View style={style}>{children}</View>,
  ListItem: ({ style, keepTogether, children }) => (
    <View style={style} wrap={keepTogether ? false : undefined}>
      {children}
    </View>
  ),
} satisfies Primitives);

export type PdfOptions = {
  /**
   * The editor preview's page breaks (`paginate()`), so every PDF page holds
   * exactly what the preview showed on it: one react-pdf Page per preview page.
   * Ignored unless they're valid for this resume (`splitPages`); then react-pdf
   * breaks the pages itself, with the same rules and the same slack.
   */
  breaks?: PageBreaks;
};

/** The resume as a react-pdf document: its template with its style (`getResumeSpec`). */
export function ResumePdf({ resume, breaks }: { resume: Resume } & PdfOptions) {
  const spec = getResumeSpec(resume);
  registerResumeFont(spec.font.family);
  const name = resume.personal.fullName;
  const valid = validBreaks(resume, breaks);
  return (
    <Document
      title={`${name} – Resume`}
      author={name}
      subject="Resume"
      creator={PRODUCT_NAME}
      producer={PRODUCT_NAME}
      language="en-IN"
    >
      <ResumeDocument resume={resume} spec={spec} p={PDF_PRIMITIVES} breaks={valid ? breaks : undefined} flowSlack={!valid} />
    </Document>
  );
}

function validBreaks(resume: Resume, breaks: PageBreaks | undefined): breaks is PageBreaks {
  return !!breaks && breaks.length > 0 && splitPages(blockCount({ resume, spec: getResumeSpec(resume), p: PDF_PRIMITIVES }), breaks).length > 1;
}

/**
 * Number of pages in a PDF react-pdf wrote (pdfkit: one `/Type /Page` object
 * per page; object dictionaries are never compressed).
 */
export function pdfPageCount(pdf: Uint8Array): number {
  return Buffer.from(pdf).toString("latin1").match(/\/Type\s*\/Page(?![A-Za-z])/g)?.length ?? 0;
}

export type RenderedPdf = {
  pdf: Buffer;
  pages: number;
  /**
   * How the pages were broken: "breaks" (the ones sent, honoured exactly),
   * "natural" (react-pdf's own: none sent, invalid ones, or ones that overflowed).
   */
  layout: "breaks" | "natural";
  /** Breaks were sent and valid but didn't fit in react-pdf, so they were discarded. */
  overflowed: boolean;
};

/**
 * The PDF, honouring `breaks` only when every page they describe FITS in
 * react-pdf. Breaks measured by another browser (Safari, Firefox) can put more
 * on a page than react-pdf's text layout fits; react-pdf would then push the
 * rest to an extra page (a near-empty page in the middle of the resume). So a
 * render with breaks that comes out with more pages than breaks + 1 is
 * discarded and the resume is rendered with react-pdf's own breaking (same
 * rules, same slack; content never lost or overlapping). Applies to any breaks
 * from outside this process (the editor's download, stored breaks).
 */
export async function renderResumePdfChecked(resume: Resume, options: PdfOptions = {}): Promise<RenderedPdf> {
  if (validBreaks(resume, options.breaks)) {
    const pdf = await renderToBuffer(<ResumePdf resume={resume} breaks={options.breaks} />);
    const pages = pdfPageCount(pdf);
    if (pages === options.breaks.length + 1) return { pdf, pages, layout: "breaks", overflowed: false };
    const natural = await renderToBuffer(<ResumePdf resume={resume} />);
    return { pdf: natural, pages: pdfPageCount(natural), layout: "natural", overflowed: true };
  }
  const pdf = await renderToBuffer(<ResumePdf resume={resume} />);
  return { pdf, pages: pdfPageCount(pdf), layout: "natural", overflowed: false };
}

/** Whole PDF in memory, with the overflow guard (`renderResumePdfChecked`). `resume` must be schema-valid. */
export async function renderResumePdf(resume: Resume, options: PdfOptions = {}): Promise<Buffer> {
  return (await renderResumePdfChecked(resume, options)).pdf;
}
