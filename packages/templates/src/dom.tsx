import type { CSSProperties } from "react";
import { cssFontFamily } from "./fonts";
import { A4 } from "./page";
import { UNITLESS, type BlockMark, type Primitives, type Style } from "./primitives";
import { PT_TO_PX } from "./spec";

/** Spec styles (pt) → inline CSS (px). React appends "px" to plain numbers. */
export function toCss(style: Style | undefined): CSSProperties {
  const css: Record<string, unknown> = {};
  if (!style) return css;
  for (const [key, value] of Object.entries(style) as [keyof Style, unknown][]) {
    css[key] = typeof value === "number" && !UNITLESS.has(key) ? Math.round(value * PT_TO_PX * 100) / 100 : value;
  }
  if (style.borderBottomWidth) css.borderBottomStyle = "solid";
  if (style.borderLeftWidth) css.borderLeftStyle = "solid";
  return css as CSSProperties;
}

/** Browser defaults that would otherwise differ from react-pdf (margins, list styles, block layout). */
// Longhands only: mixing shorthands (margin, font) with the longhands a spec
// sets makes React warn on re-render.
const RESET: CSSProperties = {
  marginTop: 0,
  marginRight: 0,
  marginBottom: 0,
  marginLeft: 0,
  paddingTop: 0,
  paddingRight: 0,
  paddingBottom: 0,
  paddingLeft: 0,
  boxSizing: "border-box",
};
const BOX: CSSProperties = { ...RESET, display: "flex", flexDirection: "column" };
const TEXT: CSSProperties = {
  ...RESET,
  fontFamily: "inherit",
  fontSize: "inherit",
  fontWeight: "inherit",
  lineHeight: "inherit",
  letterSpacing: "inherit",
  color: "inherit",
  overflowWrap: "anywhere",
};

/** `data-block` (index) and `data-gap` (space above, pt) for the preview's pagination (`measureBlocks`). */
function blockAttrs(block: BlockMark | undefined) {
  return block ? { "data-block": block.index, "data-gap": block.gap } : {};
}

function make(embedded: boolean): Primitives {
  return {
    Page: ({ style, templateId, font, pageNumber, children }) => (
      <article
        data-template={templateId}
        data-font={font}
        data-page={pageNumber}
        style={{
          ...BOX,
          ...toCss(style),
          width: A4.widthPx,
          minHeight: A4.heightPx,
          // The chosen font's @font-face rules come from `fontFaceCss` (the host
          // loads them); the default is the app's own Plus Jakarta Sans.
          fontFamily: cssFontFamily(font),
          textAlign: "left",
          WebkitFontSmoothing: "antialiased",
          printColorAdjust: "exact",
        }}
      >
        {children}
      </article>
    ),
    Box: ({ style, target, block, children }) => (
      <div data-target={target} {...blockAttrs(block)} style={{ ...BOX, ...toCss(style) }}>
        {children}
      </div>
    ),
    Text: ({ style, role, decorative, target, children }) => {
      // Standalone/PDF-like output: h1/h2. Embedded in a host page: p/h3, so the
      // host keeps its own heading outline.
      const Tag = role === "name" ? (embedded ? "p" : "h1") : role === "heading" ? (embedded ? "h3" : "h2") : "p";
      return (
        <Tag data-target={target} aria-hidden={decorative || undefined} style={{ ...TEXT, ...toCss(style) }}>
          {children}
        </Tag>
      );
    },
    Span: ({ style, target, children }) => (
      <span data-target={target} style={{ ...TEXT, ...toCss(style) }}>
        {children}
      </span>
    ),
    // In the editor preview links are plain text, so a click can't leave the editor (review C2).
    Link: ({ href, style, target, children }) =>
      embedded ? (
        <span data-target={target} style={{ ...TEXT, ...toCss(style) }}>
          {children}
        </span>
      ) : (
        <a href={href} data-target={target} style={{ ...TEXT, textDecoration: "none", ...toCss(style) }}>
          {children}
        </a>
      ),
    List: ({ style, target, children }) => (
      <ul data-target={target} style={{ ...BOX, listStyle: "none", ...toCss(style) }}>
        {children}
      </ul>
    ),
    ListItem: ({ style, target, block, children }) => (
      <li data-target={target} {...blockAttrs(block)} style={{ ...BOX, ...toCss(style) }}>
        {children}
      </li>
    ),
  };
}

/** HTML primitives. Frozen: passed whole AND read by property (minifier rule in CLAUDE.md). */
export const DOM_PRIMITIVES = Object.freeze(make(false));
export const DOM_PRIMITIVES_EMBEDDED = Object.freeze(make(true));

export const DOM_PRIMITIVES_FIND: Primitives = Object.freeze({
  ...DOM_PRIMITIVES_EMBEDDED,
  find: (key: string, value: string) => <span data-find={key}>{value}</span>,
});
