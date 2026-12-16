import { normalizePhone } from "../format/contact";
import type { Resume } from "../schemas/resume";
import { parseLooseDate } from "./map";

type Display = NonNullable<Resume["meta"]["importDisplay"]>;
type Range = NonNullable<Resume["experience"][number]["dates"]>;
type DateEntry = { id: string; dates?: Range; date?: string };

// Bound both the grammar and the length of strings eligible for display.
// Never let arbitrary metadata replace resume text or a changed date.
const MONTH = "(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)";
const DATE = String.raw`(?:${MONTH}\.?,? *\d{4}|\d{1,2}[/.-]\d{4}|\d{4}(?:-\d{2}-\d{2}|[/.-]\d{1,2})?)`;
const NOW = "present|current|currently|now|ongoing|till date|to date|today|pursuing";
const SPAN = String.raw`(${DATE})(?: *(?:–|—|-|to) *(${DATE}|${NOW}))?`;
const literal = new RegExp(`^${SPAN}$`, "i");

function matchesDate(entry: DateEntry, text: string): boolean {
  const match = literal.exec(text);
  if (!match) return false;
  const start = parseLooseDate(match[1]);
  if (!start) return false;
  const d = entry.dates;
  if (!d) return !match[2] && entry.date === start;
  if (!match[2]) return !d.current && !(d.start && d.end) && (d.start ?? d.end) === start;
  if (d.start !== start) return false;
  return d.current ? new RegExp(`^(${NOW})$`, "i").test(match[2]) : !!d.end && parseLooseDate(match[2]) === d.end;
}

function datedEntries(r: Resume): DateEntry[] {
  return [...r.education, ...r.experience, ...r.projects, ...r.certifications,
    ...r.achievements, ...r.positionsOfResponsibility, ...r.extracurriculars];
}

/** Only a unique source spelling can be assigned without guessing. */
export function captureDisplay(resume: Resume, source: string, phone?: string): number {
  const display: Display = { dates: [] };
  if (phone && source.includes(phone) && normalizePhone(phone) === resume.personal.phone &&
      /^[+\d ().-]{1,60}$/.test(phone)) display.phone = phone;
  const spans = new RegExp(String.raw`(?<![\w/])${SPAN}(?![\w/])`, "gi");
  const candidates = [...new Set(Array.from(source.matchAll(spans), m => m[0]))].filter(s => s.length <= 80);
  let uncertain = 0;
  for (const entry of datedEntries(resume)) {
    if (!entry.date && !entry.dates) continue;
    const choices = candidates.filter(text => matchesDate(entry, text));
    if (choices.length === 1) display.dates.push({ id: entry.id, text: choices[0]! });
    else uncertain++;
  }
  if (display.phone || display.dates.length) resume.meta.importDisplay = display;
  return uncertain;
}

export function importedPhone(resume: Resume) {
  const phone = resume.meta.importDisplay?.phone;
  return phone && normalizePhone(phone) === resume.personal.phone ? phone : undefined;
}

export function importedDate(resume: Resume, entry: DateEntry) {
  if (resume.meta.style?.dateFormat) return undefined;
  const original = resume.meta.importDisplay?.dates.find(d => d.id === entry.id);
  return original && matchesDate(entry, original.text) ? original.text : undefined;
}

/** A later edit back to the same value must not resurrect a discarded spelling. */
export function pruneImportDisplay(resume: Resume): Resume {
  const original = resume.meta.importDisplay;
  if (!original) return resume;
  const entries = new Map(datedEntries(resume).map(e => [e.id, e]));
  const dates = original.dates.filter(({ id, text }) => {
    const entry = entries.get(id);
    return entry && matchesDate(entry, text);
  });
  const phone = importedPhone(resume);
  if (phone === original.phone && dates.length === original.dates.length) return resume;
  const meta = { ...resume.meta };
  if (phone || dates.length) meta.importDisplay = { phone, dates };
  else delete meta.importDisplay;
  return { ...resume, meta };
}
