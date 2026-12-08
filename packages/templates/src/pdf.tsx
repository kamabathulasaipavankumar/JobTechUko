import { Document, Font, Link, Page, Text, View, renderToBuffer, renderToStream } from "@react-pdf/renderer";
import type { Resume } from "@resumora/shared";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ResumeDocument, blockCount, splitPages, type PageBreaks } from "./document";
import type { Primitives } from "./primitives";
import { getTemplateSpec } from "./templates";

/**
 * PDF entry (`@resumora/templates/pdf`, server only). Renders the same
 * `ResumeDocument` as the HTML preview through react-pdf primitives:
 * selectable text, clickable links, embedded TTF fonts, A4.
 */

export const PDF_FONT_FAMILY = "PlusJakartaSans";

const FONT_FILES = [
  { file: "PlusJakartaSans-Regular.ttf", fontWeight: 400, fontStyle: "normal" },
  { file: "PlusJakartaSans-Italic.ttf", fontWeight: 400, fontStyle: "italic" },
  { file: "PlusJakartaSans-SemiBold.ttf", fontWeight: 600, fontStyle: "normal" },
  { file: "PlusJakartaSans-Bold.ttf", fontWeight: 700, fontStyle: "normal" },
] as const;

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
    path.join(process.cwd(), "node_modules/@resumora/templates/fonts"),
  ];
  // turbopackIgnore: these dynamic paths would otherwise make Next trace the whole
  // project into the server bundle; the fonts are shipped explicitly through
  // `outputFileTracingIncludes` in apps/web/next.config.ts.
  for (const dir of candidates) {
    if (dir && existsSync(/*turbopackIgnore: true*/ path.join(/*turbopackIgnore: true*/ dir, FONT_FILES[0].file))) return dir;
  }
  throw new Error(`Resume fonts not found (looked in: ${candidates.filter(Boolean).join(", ")})`);
}

let fontsRegistered = false;
function registerFonts() {
  if (fontsRegistered) return;
  const dir = fontDir();
  Font.register({
    family: PDF_FONT_FAMILY,
    fonts: FONT_FILES.map((f) => ({ src: path.join(/*turbopackIgnore: true*/ dir, f.file), fontWeight: f.fontWeight, fontStyle: f.fontStyle })),
  });
  // No automatic hyphenation: wrap like the browser preview, and keep words whole for ATS text extraction.
  Font.registerHyphenationCallback((word) => [word]);
  fontsRegistered = true;
}

/** react-pdf primitives. Frozen: passed whole AND read by property (CLAUDE.md minifier rule). */
export const PDF_PRIMITIVES: Primitives = Object.freeze({
  Page: ({ style, children }) => (
    <Page size="A4" style={{ fontFamily: PDF_FONT_FAMILY, ...style }}>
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

/** The resume as a react-pdf document, in the template named by `resume.meta.templateId`. */
export function ResumePdf({ resume, breaks }: { resume: Resume } & PdfOptions) {
  registerFonts();
  const name = resume.personal.fullName;
  const spec = getTemplateSpec(resume.meta.templateId);
  const valid = breaks && breaks.length > 0 && splitPages(blockCount({ resume, spec, p: PDF_PRIMITIVES }), breaks).length > 1;
  return (
    <Document
      title={`${name} – Resume`}
      author={name}
      subject="Resume"
      creator="Resumora"
      producer="Resumora"
      language="en-IN"
    >
      <ResumeDocument resume={resume} spec={spec} p={PDF_PRIMITIVES} breaks={valid ? breaks : undefined} flowSlack={!valid} />
    </Document>
  );
}

/** Whole PDF in memory (tests, small documents). `resume` must be schema-valid. */
export function renderResumePdf(resume: Resume, options: PdfOptions = {}): Promise<Buffer> {
  return renderToBuffer(<ResumePdf resume={resume} {...options} />);
}

/** PDF as a Node stream (route handlers). `resume` must be schema-valid. */
export function renderResumePdfStream(resume: Resume, options: PdfOptions = {}): Promise<NodeJS.ReadableStream> {
  return renderToStream(<ResumePdf resume={resume} {...options} />);
}
