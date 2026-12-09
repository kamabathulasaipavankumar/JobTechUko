import { PRODUCT_NAME, type ResumeFontId } from "@jobtechuko/shared";

/**
 * The resume fonts (SIL Open Font License 1.1; licences next to the files).
 * Client- and server-safe: data only.
 *
 * - The PDF embeds the TTFs in packages/templates/fonts/<dir>/ (registered
 *   lazily, only the font a resume uses; see pdf.tsx).
 * - The browser preview loads the same glyphs from /resume-fonts/<dir>/
 *   (apps/web/public), only for the chosen font (`fontFaceCss`).
 * - Both renderers use THIS face list, so a missing weight maps the same way
 *   in both: fonts without a 600 weight use their Bold file for 600.
 *
 * Built by scripts/build-resume-fonts.py (how each file was derived is there).
 */

export type FontFaceFile = { readonly weight: 400 | 600 | 700; readonly italic: boolean; readonly file: string };

export type ResumeFont = {
  readonly id: ResumeFontId;
  readonly label: string;
  /** Short hint for the picker ("Arial-compatible"). */
  readonly note: string;
  readonly serif: boolean;
  /** Folder under packages/templates/fonts and /resume-fonts. */
  readonly dir: string;
  /** File extension served to the browser ("ttf" for fonts we may not modify). null: the app already loads it. */
  readonly web: "woff2" | "ttf" | null;
  readonly faces: readonly FontFaceFile[];
};

const faces = (prefix: string, semibold: boolean): readonly FontFaceFile[] =>
  Object.freeze([
    { weight: 400, italic: false, file: `${prefix}-Regular` },
    { weight: 400, italic: true, file: `${prefix}-Italic` },
    { weight: 600, italic: false, file: `${prefix}-${semibold ? "SemiBold" : "Bold"}` },
    { weight: 700, italic: false, file: `${prefix}-Bold` },
  ]);

const font = (f: ResumeFont): ResumeFont => Object.freeze(f);

/** In picker order. Frozen (CLAUDE.md minifier rule). */
export const RESUME_FONTS: readonly ResumeFont[] = Object.freeze([
  font({ id: "plus-jakarta-sans", label: "Plus Jakarta Sans", note: "Default, modern", serif: false, dir: "plus-jakarta-sans", web: null, faces: faces("PlusJakartaSans", true) }),
  font({ id: "arimo", label: "Arimo", note: "Arial-compatible", serif: false, dir: "arimo", web: "woff2", faces: faces("Arimo", true) }),
  font({ id: "carlito", label: "Carlito", note: "Calibri-compatible", serif: false, dir: "carlito", web: "ttf", faces: faces("Carlito", false) }),
  font({ id: "tinos", label: "Tinos", note: "Times-compatible serif", serif: true, dir: "tinos", web: "woff2", faces: faces("Tinos", false) }),
  font({ id: "inter", label: "Inter", note: "Clean, very legible", serif: false, dir: "inter", web: "woff2", faces: faces("Inter", true) }),
  font({ id: "lato", label: "Lato", note: "Friendly, rounded", serif: false, dir: "lato", web: "ttf", faces: faces("Lato", true) }),
  font({ id: "source-serif-4", label: "Source Serif 4", note: "Elegant serif", serif: true, dir: "source-serif-4", web: "woff2", faces: faces("SourceSerif4", true) }),
]);

export const DEFAULT_FONT_ID: ResumeFontId = "plus-jakarta-sans";

/** The font for an id (unknown ids fall back to the default). */
export function getResumeFont(id: ResumeFontId | string | undefined): ResumeFont {
  return RESUME_FONTS.find((f) => f.id === id) ?? RESUME_FONTS[0]!;
}

/** Family name for the preview's @font-face rules (unique, so a locally installed copy is never used instead). */
export function cssFamilyName(id: ResumeFontId): string {
  return `${PRODUCT_NAME} ${getResumeFont(id).label}`;
}

/** CSS `font-family` value for the preview. */
export function cssFontFamily(id: ResumeFontId): string {
  const f = getResumeFont(id);
  // The web app's Plus Jakarta Sans (next/font/google) has the same metrics as
  // the TTFs embedded in the PDF (measured: 0.00% width difference at 400/600/700).
  if (f.web === null) return "var(--font-sans, 'Plus Jakarta Sans', ui-sans-serif, system-ui, sans-serif)";
  return `'${cssFamilyName(f.id)}', ${f.serif ? "serif" : "sans-serif"}`;
}

/**
 * @font-face rules for one font (empty for the default, which the app already
 * loads). The browser downloads a face only when text uses it.
 */
export function fontFaceCss(id: ResumeFontId, baseUrl = "/resume-fonts"): string {
  const f = getResumeFont(id);
  if (f.web === null) return "";
  const format = f.web === "woff2" ? "woff2" : "truetype";
  return f.faces
    .map(
      (face) =>
        `@font-face{font-family:'${cssFamilyName(f.id)}';src:url('${baseUrl}/${f.dir}/${face.file}.${f.web}') format('${format}');` +
        `font-weight:${face.weight};font-style:${face.italic ? "italic" : "normal"};font-display:block}`,
    )
    .join("\n");
}

/** `FontFaceSet.load` descriptors for every face the layout uses (to know when the preview can be measured). */
export function fontLoadDescriptors(id: ResumeFontId): string[] {
  const f = getResumeFont(id);
  if (f.web === null) return [];
  return ([400, 600, 700] as const).map((w) => `${w} 12px '${cssFamilyName(f.id)}'`);
}
