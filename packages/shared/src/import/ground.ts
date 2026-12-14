import type { ImportDraft } from "./draft";

/**
 * Never-invent for import, in code: every value the AI extracted must be
 * supported by the ORIGINAL text (with contacts already restored).
 * - every number in a value must appear in the text;
 * - at least 80% of its words (3+ letters, case-folded) must appear in the text,
 *   which allows re-ordering and light reformatting but not rewriting or adding;
 * - dates: only their years are checked (months are often written as words).
 * Values that fail are dropped (a required field becomes empty and is highlighted
 * on the review screen). Enum fields and skill-category labels are exempt.
 */

export const GROUNDING_MIN_WORD_RATIO = 0.8;

type SourceIndex = { words: Set<string>; numbers: Set<string>; lower: string };

const WORD_RE = /[\p{L}]{3,}/gu;
const NUMBER_RE = /\d+(?:\.\d+)?/g;

function normNumber(n: string): string {
  const value = Number(n);
  return Number.isFinite(value) ? String(value) : n;
}

export function indexSource(text: string): SourceIndex {
  const lower = text.normalize("NFKC").toLowerCase();
  return {
    lower,
    words: new Set(lower.match(WORD_RE) ?? []),
    numbers: new Set((lower.match(NUMBER_RE) ?? []).flatMap((n) => [n, normNumber(n)])),
  };
}

/** True when `value` is supported by the source text. */
export function isGrounded(value: string, source: SourceIndex): boolean {
  const lower = value.normalize("NFKC").toLowerCase();
  for (const n of lower.match(NUMBER_RE) ?? []) {
    if (!source.numbers.has(n) && !source.numbers.has(normNumber(n))) return false;
  }
  const words = lower.match(WORD_RE) ?? [];
  if (words.length === 0) {
    // Only short tokens ("C", "R", "C++", "A+"): must appear in the text as written.
    const compact = lower.trim();
    return compact === "" || source.lower.includes(compact);
  }
  const found = words.filter((w) => source.words.has(w)).length;
  return found / words.length >= GROUNDING_MIN_WORD_RATIO;
}

/** Dates: every 4-digit year must appear in the text. */
function isDateGrounded(value: string, source: SourceIndex): boolean {
  return (value.match(/\d{4}/g) ?? []).every((y) => source.numbers.has(y));
}

export function groundDraft(draft: ImportDraft, sourceText: string): { draft: ImportDraft; dropped: number } {
  const source = indexSource(sourceText);
  let dropped = 0;

  const keep = (v: string | null | undefined): string | null | undefined => {
    if (v === null || v === undefined || v.trim() === "") return v;
    if (isGrounded(v, source)) return v;
    dropped++;
    return null;
  };
  const keepDate = (v: string | null | undefined): string | null | undefined => {
    if (!v || isDateGrounded(v, source)) return v;
    dropped++;
    return null;
  };
  const keepList = (list: readonly string[] | null | undefined): string[] | null | undefined =>
    list ? list.filter((item) => item.trim() === "" || keep(item) !== null) : list;
  const dates = <D extends { start?: string | null; end?: string | null } | null | undefined>(d: D): D =>
    d ? ({ ...d, start: keepDate(d.start), end: keepDate(d.end) } as D) : d;
  const links = <L extends { label?: string | null; url: string }>(list: readonly L[] | null | undefined) =>
    list?.filter((l) => keep(l.url) !== null);
  const highlights = (list: ImportDraft["achievements"]) =>
    list?.map((h) => ({
      ...h,
      title: keep(h.title),
      organization: keep(h.organization),
      date: keepDate(h.date),
      description: keep(h.description),
    }));

  const p = draft.personal;
  const out: ImportDraft = {
    personal: p
      ? {
          ...p,
          fullName: keep(p.fullName),
          headline: keep(p.headline),
          email: keep(p.email),
          phone: keep(p.phone),
          city: keep(p.city),
          state: keep(p.state),
          links: links(p.links),
        }
      : p,
    summary: keep(draft.summary),
    education: draft.education?.map((e) => {
      let score = e.score;
      if (score) {
        const ok = typeof score.value === "number" ? isGrounded(String(score.value), source) : isGrounded(score.value, source);
        if (!ok) {
          dropped++;
          score = null;
        }
      }
      return {
        ...e,
        institution: keep(e.institution),
        degree: keep(e.degree),
        fieldOfStudy: keep(e.fieldOfStudy),
        boardOrUniversity: keep(e.boardOrUniversity),
        dates: dates(e.dates),
        score,
        highlights: keepList(e.highlights),
      };
    }),
    experience: draft.experience?.map((e) => ({
      ...e,
      role: keep(e.role),
      organization: keep(e.organization),
      location: keep(e.location),
      dates: dates(e.dates),
      bullets: keepList(e.bullets),
    })),
    projects: draft.projects?.map((pr) => ({
      ...pr,
      name: keep(pr.name),
      organization: keep(pr.organization),
      role: keep(pr.role),
      description: keep(pr.description),
      techStack: keepList(pr.techStack),
      links: links(pr.links),
      dates: dates(pr.dates),
      bullets: keepList(pr.bullets),
    })),
    // Category labels ("Languages", "Tools") are headings the AI may name; the skills themselves are checked.
    skills: draft.skills?.map((g) => ({ ...g, skills: keepList(g.skills) })),
    certifications: draft.certifications?.map((c) => ({
      ...c,
      name: keep(c.name),
      issuer: keep(c.issuer),
      date: keepDate(c.date),
      credentialUrl: keep(c.credentialUrl),
    })),
    achievements: highlights(draft.achievements),
    positionsOfResponsibility: highlights(draft.positionsOfResponsibility),
    extracurriculars: highlights(draft.extracurriculars),
    languages: draft.languages?.map((l) => ({ ...l, name: keep(l.name) })),
  };
  return { draft: out, dropped };
}
