import type { ResumeFontId } from "@jobtechuko/shared";
import type { ReactNode } from "react";

/**
 * The small style subset both renderers support identically (browser CSS and
 * react-pdf's Yoga layout). Lengths are numbers in PDF points; the HTML adapter
 * converts them to px. Nothing else may be used in `ResumeDocument`.
 */
export type Style = {
  flexDirection?: "row" | "column";
  flexWrap?: "wrap" | "nowrap";
  justifyContent?: "flex-start" | "center" | "space-between";
  alignItems?: "flex-start" | "baseline" | "center";
  flexGrow?: number;
  flexShrink?: number;
  flexBasis?: number;
  rowGap?: number;
  columnGap?: number;
  paddingTop?: number;
  paddingBottom?: number;
  paddingLeft?: number;
  paddingRight?: number;
  marginTop?: number;
  marginBottom?: number;
  marginLeft?: number;
  marginRight?: number;
  width?: number;
  fontSize?: number;
  fontWeight?: 400 | 600 | 700;
  fontStyle?: "normal" | "italic";
  lineHeight?: number;
  letterSpacing?: number;
  textAlign?: "left" | "center";
  textTransform?: "uppercase" | "none";
  color?: string;
  backgroundColor?: string;
  borderBottomWidth?: number;
  borderBottomColor?: string;
  borderLeftWidth?: number;
  borderLeftColor?: string;
};

/** Unitless style keys (everything else numeric is a length in pt). */
export const UNITLESS = new Set<keyof Style>(["flexGrow", "flexShrink", "fontWeight", "lineHeight"]);

/**
 * `target`: where this element's content comes from in the resume, as a
 * `targetKey` from @jobtechuko/shared ("projects:p1:bullets:0"). The HTML
 * renderer writes it as `data-target` so the editor can highlight what a
 * suggestion points at; the PDF ignores it.
 */
type WithChildren = { style?: Style; children?: ReactNode; target?: string };

/**
 * Marks one unbreakable block of the layout (see `ResumeDocument`). The HTML
 * renderer writes `data-block` / `data-gap` so the preview can measure blocks
 * and paginate them exactly like the PDF; the PDF ignores it.
 */
export type BlockMark = { index: number; gap: number };

/** `keepTogether`: never split across PDF pages. `block`: this is one of the layout's blocks. */
type Unbreakable = { keepTogether?: boolean; block?: BlockMark };

/**
 * Renderer adapter. `ResumeDocument` only uses these, so the HTML preview
 * (dom.tsx) and the PDF (pdf.tsx) render the same tree.
 */
export type Primitives = {
  /** Only the interactive HTML preview decorates printed field values. */
  find?: (key: string, value: string) => ReactNode;
  /**
   * One A4 page. The PDF adds more pages when content overflows. `pageNumber`
   * is set when the document is split into pages (1-based).
   */
  Page: (props: WithChildren & { templateId: string; font: ResumeFontId; pageNumber?: number }) => ReactNode;
  /** Layout box (a flex column unless `flexDirection` says otherwise). */
  Box: (props: WithChildren & Unbreakable) => ReactNode;
  /**
   * Block of text. `role` sets the HTML element (name → h1/p, heading → h2/h3).
   * `decorative` (bullets, separators) is hidden from screen readers.
   */
  Text: (props: WithChildren & { role?: "name" | "heading"; decorative?: boolean }) => ReactNode;
  /** Inline run inside a Text. */
  Span: (props: WithChildren) => ReactNode;
  /** Clickable link (plain text in the embedded editor preview). */
  Link: (props: WithChildren & { href: string }) => ReactNode;
  /** Bulleted list; items render their own bullet glyph so both outputs match. */
  List: (props: WithChildren) => ReactNode;
  ListItem: (props: WithChildren & Unbreakable) => ReactNode;
};
