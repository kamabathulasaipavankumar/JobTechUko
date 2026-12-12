import type { Resume } from "../schemas/resume";

/**
 * Fingerprint of a resume's CONTENT, for "is this analysis outdated?".
 * Excludes `meta` (template, section order, target role), so switching the
 * template doesn't make an analysis outdated. cyrb53: a fast, pure-JS 53-bit
 * hash that also runs in React Native (WebCrypto's SHA-256 isn't synchronous
 * there). Change detection only, not security.
 */
export function hashResumeContent(resume: Resume): string {
  const { meta: _meta, ...content } = resume;
  void _meta;
  return cyrb53(canonicalJson(content)).toString(16).padStart(14, "0");
}

/**
 * Key of everything that decides where a resume's pages break: the whole
 * document (content, template, section order, style) plus the renderer's
 * `layoutVersion` (`LAYOUT_VERSION` in @jobtechuko/templates; bumped whenever
 * the layout changes how tall a block is). Breaks measured for one key are
 * only reused for a document with the same key.
 */
export function hashResumeLayout(resume: Resume, layoutVersion: number): string {
  return `${layoutVersion}:${cyrb53(canonicalJson(resume)).toString(16).padStart(14, "0")}`;
}

/** cyrb53 of a string as 14 hex digits (change detection and de-duplication only, not security). */
export function hashText(text: string): string {
  return cyrb53(text).toString(16).padStart(14, "0");
}

/** JSON with object keys sorted, so key order never changes the hash. */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

function cyrb53(str: string, seed = 0): number {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}
