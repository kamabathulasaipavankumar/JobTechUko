import {
  ACCENT_IDS, CONTACT_ITEMS, ORIGINAL_LAYOUT_THRESHOLD, OriginalLayoutSchema, SectionTitleSchema,
  type ContactItem, type LayoutSkipReason, type OriginalLayout, type ResumeFontId,
} from "@jobtechuko/shared";
import { ACCENT_COLORS, RESUME_FONTS } from "@jobtechuko/templates";
import { pdfRows, type PdfDocument, type Row } from "./pdf-geometry";

export type Detection = { profile: OriginalLayout } | { reason: LayoutSkipReason };
type Options = OriginalLayout["options"];
type Section = NonNullable<Options["sectionOrder"]>[number];
const titles: Record<Section, RegExp> = {
  summary: /^(?:(?:professional|career|profile) )?(?:summary|objective|profile|about me)$/i,
  skills: /^(?:(?:technical|core|key|professional) )?(?:skills|competencies|expertise|proficiencies)$/i,
  education: /^(?:education(?:al background)?|academic qualifications|academics|academic details)$/i,
  experience: /^(?:(?:work|professional|industry|internship|relevant) )?(?:experience|employment|internships?)$/i,
  projects: /^(?:(?:academic|personal|selected|technical|key) )?projects$/i,
  certifications: /^(?:certifications|certificates|licenses and certifications)$/i,
  achievements: /^(?:achievements|awards|awards (?:and|&) achievements)$/i,
  positionsOfResponsibility: /^positions? of responsibility$/i,
  extracurriculars: /^extra[ -]?curricular(?:s| activities)$/i,
  languages: /^(?:spoken )?languages(?: known)?$/i,
};
function section(text: string) {
  return (Object.keys(titles) as Section[]).find(key => titles[key].test(text.replace(/:$/, "")));
}

// A trailing style word on a PostScript name: "Lato-BoldItalic", "TimesNewRomanPS-BoldMT".
const FONT_STYLE = /(?:regular|book|roman|normal|medium|semibold|demibold|demi|bold|extrabold|black|heavy|light|extralight|thin|italic|oblique|condensed|psmt|mt|ps)$/;
const fontKey = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "");
const BUNDLED = RESUME_FONTS.map(f => [fontKey(f.label), f.id] as const);

/**
 * The family of a PDF font name, as a key: the subset prefix ("ABCDEF+"), the
 * style after "-" or "," and trailing style words go ("ABCDEF+Lato-Bold" →
 * "lato", "Arial,BoldItalic" → "arial", "TimesNewRomanPSMT" → "timesnew").
 */
export function fontFamilyKey(name = ""): string {
  let key = fontKey(name.replace(/^[A-Z]{6}\+/, "").split(/[-,]/)[0]!);
  for (let next = key.replace(FONT_STYLE, ""); next !== key && next.length >= 3; next = key.replace(FONT_STYLE, "")) key = next;
  return key;
}

/**
 * The bundled font for a PDF font name: the same family first (Lato, Inter,
 * Arimo, … are bundled), and only when none matches a metric-compatible or
 * similar one (Calibri → Carlito, Times → Tinos, Arial → Arimo, …).
 */
export function fontClass(name = ""): ResumeFontId | undefined {
  const family = fontFamilyKey(name);
  if (!family) return;
  const same = BUNDLED.find(([key]) => family === key);
  if (same) return same[1];
  if (/calibri/.test(family)) return "carlito";
  if (/times/.test(family)) return "tinos";
  if (/arial|helvetica|liberationsans/.test(family)) return "arimo";
  if (/serif|garamond|georgia|cambria|palatino|book/.test(family)) return "source-serif-4";
  if (/roboto|opensans|sans|aptos|segoe|verdana|tahoma/.test(family)) return "inter";
}

const rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
function accent(hex: string) {
  const color = rgb(hex);
  const distance = (id: typeof ACCENT_IDS[number]) =>
    rgb(ACCENT_COLORS[id].color).reduce((sum, n, i) => sum + (n - color[i]!) ** 2, 0);
  return [...ACCENT_IDS].sort((a, b) => distance(a) - distance(b))[0]!;
}

const date = /\b(?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+|(?:0[1-9]|1[0-2])\/)?(?:19|20)\d{2}(?:\s*[-–—]\s*(?:present|current|.*(?:19|20)\d{2}))?$/i;
const role = /\b(?:intern|engineer|developer|analyst|manager|designer|consultant|associate|trainee|lead|specialist)\b/i;
function contact(text: string): ContactItem | undefined {
  if (/@/.test(text)) return "email";
  if (/https?:|www\.|linkedin|github|portfolio|\w+\.\w+\//i.test(text)) return "links";
  if (/^[+()\d .-]+$/.test(text) && text.replace(/\D/g, "").length >= 7) return "phone";
  if (/^[\p{L} .-]+, *[\p{L} .-]+$/u.test(text)) return "location";
}

function detect(rows: Row[]): Detection {
  // Reject parallel text columns, but allow a right-aligned date or location.
  const parallel = rows.filter(r => !r.text.includes("@")).filter(r => r.parts.some((part, i) => i && part.x > r.width * .33 &&
    part.x < r.width * .66 && part.x - r.parts[i - 1]!.end > 20 && !date.test(part.text)));
  const rightHeadings = rows.filter(r => r.parts.some(p => p.x > r.width * .35 && section(p.text)));
  // Opposite columns may use staggered baselines, so row pairing alone is insufficient.
  const rightText = rows.filter(r => r.x > r.width * .35 && r.x < r.width * .68 && !date.test(r.text));
  const leftText = rows.filter(r => r.x < r.width * .25 && r.end < r.width * .6);
  const staggered = rightText.length >= 3 && leftText.length >= 3 && rightHeadings.length > 0;
  if (staggered || parallel.length >= 3 || (rightHeadings.length && (parallel.length || rightHeadings.length >= 2))) {
    return { reason: "two_column" };
  }

  const headings: Row[] = [];
  const order: Section[] = [];
  const body = new Map<Section, Row[]>();
  const header: Row[] = [];
  let current = header;
  for (const row of rows) {
    const key = section(row.text);
    if (!key) { current.push(row); continue; }
    if (!body.has(key)) {
      order.push(key);
      headings.push(row);
      body.set(key, []);
    }
    current = body.get(key)!;
  }
  if (order.length < 2) return { reason: "low_confidence" };

  const options: Options = {};
  const evidence = {} as OriginalLayout["evidence"];
  // Confidence is evidence agreement capped by the strength of the signal.
  // An empty observation or split vote never turns into a renderer default.
  function record<K extends keyof Options>(key: K, values: Options[K][], strength = 1) {
    const votes = new Map<Options[K], number>();
    for (const value of values) if (value !== undefined) votes.set(value, (votes.get(value) ?? 0) + 1);
    const best = [...votes].sort((a, b) => b[1] - a[1])[0];
    const confidence = best ? Math.min(strength, best[1] / values.length) : 0;
    if (best && confidence >= ORIGINAL_LAYOUT_THRESHOLD) {
      options[key] = best[0];
      evidence[key] = { confidence };
    } else {
      const reason = !values.length ? "missing" : !best ? "unsupported" : votes.size > 1 ? "inconsistent" : "ambiguous";
      evidence[key] = { confidence, reason };
    }
  }
  record("sectionOrder", [order]);
  record("sectionTitles", [Object.fromEntries(headings.flatMap((h, i) =>
    SectionTitleSchema.safeParse(h.text).success ? [[order[i], h.text]] : []))]);
  const name = header.slice(0, 4).sort((a, b) => b.size - a.size)[0];
  record("headerAlign", name ? [Math.abs(name.x + name.end - name.width) < 24 ? "center" :
    Math.abs(name.x - headings[0]!.x) < 15 ? "left" : undefined] : []);
  const contacts = header.filter(r => /@|linkedin|github|\d{7}/i.test(r.text));
  const items = contacts.flatMap(r => r.parts.flatMap(p => p.text.split(/[|·•]/).map(t => contact(t.trim()))));
  const found = [...new Set(items.filter((x): x is ContactItem => !!x))];
  record("contactOrder", found.length ? [[...found, ...CONTACT_ITEMS.filter(x => !found.includes(x))]] : [],
    found.length < 2 ? .4 : found.length === 4 ? 1 : .8);
  record("contactSeparator", contacts.map(r => /\|/.test(r.text) ? "pipe" : /[·•]/.test(r.text) ? "dot" :
    r.parts.length > 1 ? "none" : undefined));
  record("headingCase", headings.map(h => h.text === h.text.toUpperCase() ? "upper" : /^[A-Z]/.test(h.text) ? "title" : undefined));
  record("headingWeight", headings.map(h => /semibold|demi/i.test(h.font ?? "") ? "semibold" :
    /bold|black|heavy/i.test(h.font ?? "") ? "bold" : undefined));
  const colors = headings.map(h => h.color && /^#[\da-f]{6}$/i.test(h.color) ? h.color : undefined);
  record("headingColor", colors.map(c => c ? Math.max(...rgb(c)) < 55 ? "black" : "accent" : undefined));
  record("accent", colors.map(c => c ? accent(c) : undefined), .9);
  record("headingRule", headings.map(h => h.rule));
  // One vote per text run with letters: a bullet or separator drawn in another font
  // (Word often draws "•" in Calibri) must not outvote the text after it.
  record("font", [...body.values()].flat().flatMap(r => r.parts)
    .filter(p => /\p{L}{2}/u.test(p.text)).map(p => fontClass(p.font)), .9);

  const experience = body.get("experience") ?? [];
  const first = experience[0]?.text ?? "";
  const roleAt = first.search(role);
  record("entryLayout", experience.length ? [roleAt >= 0
    ? /[—–|]/.test(first.slice(0, roleAt)) ? "company-first" : "role-first"
    : role.test(experience[1]?.text ?? "") ? "company-first" : undefined] : [], .85);
  const projects = body.get("projects") ?? [];
  record("projectTech", projects.filter(r => /\||^(?:tech(?: stack)?|technologies|tools):/i.test(r.text))
    .map(r => /\|/.test(r.text) ? "inline" : "line"), .85);
  const skills = body.get("skills") ?? [];
  record("skillsLayout", skills.map(r => r.text.includes(":") ? "rows" : /[,·|]/.test(r.text) ? "list" : undefined));
  const dated = [...experience, ...(body.get("education") ?? []), ...projects].filter(r => date.test(r.text));
  // The format is read from dates that show a month. Year-only ranges (normal in
  // Education and Certifications) fit any format; only "Nov 2025" vs "11/2025" conflicts.
  const dateStyles = [...dated, ...(body.get("certifications") ?? []).filter(r => date.test(r.text))].map(r => {
    const match = r.text.match(date)![0];
    const numeric = /\b(?:0[1-9]|1[0-2])\/(?:19|20)\d{2}/.test(match);
    const short = /\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+(?:19|20)\d{2}/i.test(match);
    return numeric && short ? "mixed" : numeric ? "numeric" : short ? "short" : "year";
  });
  const months = dateStyles.filter(style => style !== "year");
  record("dateFormat", months.length
    ? months.map(style => style === "mixed" ? undefined : style)
    : dateStyles.map(() => "year" as const));
  record("datePosition", dated.map(r => {
    const last = r.parts.at(-1)!;
    if (last.x > r.width * .6 && last.end > r.width * .8) return "right";
    return r.text.search(date) > 0 && r.x < r.width * .5 ? "inline" : undefined;
  }));
  const scores = Object.values(evidence);
  const overall = scores.reduce((sum, s) => sum + s.confidence, 0) / scores.length;
  const parsed = OriginalLayoutSchema.safeParse({ v: 1, overall, options, evidence });
  return parsed.success ? { profile: parsed.data } : { reason: "low_confidence" };
}

export async function detectLayout(pdf: PdfDocument): Promise<Detection> {
  try {
    const rows = await pdfRows(pdf);
    if (rows) return detect(rows);
  } catch {
    // Optional geometry must never invalidate usable text or expose document content in logs.
  }
  return { reason: "unsupported_pdf" };
}
