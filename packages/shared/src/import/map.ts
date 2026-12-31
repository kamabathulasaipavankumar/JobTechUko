import { newResumeMeta } from "../resume-factory";
import { linkLabelFor, normalizePhone, normalizeUrl } from "../format/contact";
import {
  PartialDateSchema,
  RESUME_SCHEMA_VERSION,
  type Education,
  type Experience,
  type Resume,
  type SectionKey,
} from "../schemas/resume";
import type { ImportDraft } from "./draft";

/**
 * Turns a (restored, grounded) ImportDraft into a Resume-shaped document with
 * fresh ids. The result may still be INVALID (an empty institution, a too-long
 * bullet): the review screen shows those fields highlighted for the student to
 * fix, and only a valid document can be created. Strings are never cut; lists
 * are capped to what the editor allows, with a warning.
 */

export type ImportStats = {
  /** Entries (education/experience/projects) with no usable dates. */
  undated: number;
  /** First section that has an undated entry. */
  undatedSection?: SectionKey;
  /** Date strings that couldn't be read as a date. */
  unreadableDates: number;
  /** Sections where entries or list items were cut to the editor's limits. */
  clipped: ImportSection[];
};

/** Basics ("personal") plus every resume section. */
export type ImportSection = "personal" | SectionKey;

type DraftDates = NonNullable<NonNullable<ImportDraft["experience"]>[number]["dates"]>;
type DraftLink = NonNullable<NonNullable<ImportDraft["personal"]>["links"]>[number];

const MONTHS: Record<string, string> = {
  jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06",
  jul: "07", aug: "08", sep: "09", sept: "09", oct: "10", nov: "11", dec: "12",
};
const PRESENT_RE = /^(present|current|currently|now|ongoing|till date|to date|today|pursuing)$/i;

/** "Jun 2023", "June, 2023", "06/2023", "2023-06", "2023" → PartialDate; anything else → undefined. */
export function parseLooseDate(value: string | null | undefined): string | undefined {
  const v = value?.trim().replace(/\s+/g, " ");
  if (!v) return undefined;
  if (PartialDateSchema.safeParse(v).success) return v;
  let m = /^([A-Za-z]{3,9})\.?,?\s*(\d{4})$/.exec(v);
  if (m) {
    const month = MONTHS[m[1]!.slice(0, m[1]!.toLowerCase().startsWith("sept") ? 4 : 3).toLowerCase()];
    return month ? `${m[2]}-${month}` : undefined;
  }
  m = /^(\d{1,2})[/.-](\d{4})$/.exec(v);
  if (m) {
    const month = Number(m[1]);
    return month >= 1 && month <= 12 ? `${m[2]}-${String(month).padStart(2, "0")}` : undefined;
  }
  m = /^(\d{4})[/.](\d{1,2})$/.exec(v);
  if (m) {
    const month = Number(m[2]);
    return month >= 1 && month <= 12 ? `${m[1]}-${String(month).padStart(2, "0")}` : undefined;
  }
  return undefined;
}

/** A best guess at the education level from the degree text, when the AI gave none. */
export function guessEducationLevel(degree: string | null | undefined, institution?: string | null): Education["level"] {
  const t = `${degree ?? ""} ${institution ?? ""}`.toLowerCase();
  if (/\b(class|std\.?|standard|grade)\s*(x|10)(th)?\b|\bssc\b|\bsslc\b|matric|\b10th\b/.test(t)) return "class_10";
  if (/\b(class|std\.?|standard|grade)\s*(xii|12)(th)?\b|\bhsc\b|intermediate|\bpuc\b|\b12th\b/.test(t)) return "class_12";
  if (/diploma|polytechnic/.test(t)) return "diploma";
  if (/ph\.?\s?d|doctor/.test(t)) return "doctorate";
  if (/\b(m\.?\s?tech|m\.?\s?e\b|mba|m\.?\s?sc|mca|m\.?\s?com|m\.?\s?a\b|master|pgdm|post\s?grad)/.test(t)) return "postgraduate";
  if (/\b(b\.?\s?tech|b\.?\s?e\b|b\.?\s?sc|bca|b\.?\s?com|b\.?\s?a\b|bba|b\.?\s?arch|b\.?\s?pharm|mbbs|bachelor|under\s?grad)/.test(t))
    return "undergraduate";
  return "other";
}

const str = (v: string | null | undefined): string | undefined => {
  const t = v?.trim();
  return t ? t : undefined;
};

/** Company-name endings: "Example Systems Pvt Ltd", "Acme Technologies", "IIT Madras Robotics Club". */
const ORG_SUFFIX = /\b(pvt\.?|private|ltd\.?|limited|llp|inc\.?|corp\.?|corporation|technologies|technology|solutions|systems|labs?|software|infotech|consultancy|services|university|college|institute|club|society|foundation)$/i;

/**
 * Is this "description" only an organization's name? A short line (at most 5
 * words, no sentence punctuation) that is an organization the resume names
 * elsewhere, or ends like a company or institute name.
 */
export function isOrganizationLine(line: string | undefined, knownOrgs: readonly string[]): boolean {
  if (!line) return false;
  const text = line.trim().replace(/[,.]$/, "");
  if (!text || /[.!?;:]/.test(text.replace(/\b(pvt|ltd|inc|corp)\./gi, "$1")) || text.split(/\s+/).length > 5) return false;
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  return knownOrgs.some((o) => norm(o) === norm(text)) || ORG_SUFFIX.test(text);
}

export function draftToResume(
  draft: ImportDraft,
  { newId }: { newId: () => string },
): { resume: Resume; stats: ImportStats } {
  const stats: ImportStats = { undated: 0, unreadableDates: 0, clipped: [] };
  const knownOrgs = [
    ...(draft.experience ?? []).map((e) => e.organization),
    ...[...(draft.achievements ?? []), ...(draft.positionsOfResponsibility ?? []), ...(draft.extracurriculars ?? [])].map((h) => h.organization),
  ]
    .map((o) => str(o))
    .filter((o): o is string => Boolean(o));
  const clip = <T>(section: ImportSection, list: readonly T[], max: number): T[] => {
    if (list.length > max && !stats.clipped.includes(section)) stats.clipped.push(section);
    return list.slice(0, max);
  };
  const strings = (section: ImportSection, list: readonly string[] | null | undefined, max: number) =>
    clip(section, (list ?? []).map((s) => s.trim()).filter(Boolean), max);

  const date = (v: string | null | undefined) => {
    const parsed = parseLooseDate(v);
    if (str(v) && !parsed && !PRESENT_RE.test(v!.trim())) stats.unreadableDates++;
    return parsed;
  };
  const range = (section: SectionKey, d: DraftDates | null | undefined) => {
    const endIsPresent = Boolean(d?.end && PRESENT_RE.test(d.end.trim()));
    const start = date(d?.start);
    const end = endIsPresent ? undefined : date(d?.end);
    const current = Boolean(d?.current) || endIsPresent;
    if (!start && !end) {
      stats.undated++;
      stats.undatedSection ??= section;
      return current ? { current: true } : undefined;
    }
    return { start, end: current ? undefined : end, current };
  };
  const links = (section: ImportSection, list: readonly DraftLink[] | null | undefined, max: number) =>
    clip(
      section,
      (list ?? [])
        .filter((l) => str(l.url))
        .map((l) => {
          const url = normalizeUrl(l.url);
          return { id: newId(), label: str(l.label) ?? linkLabelFor(url), url };
        }),
      max,
    );
  const highlights = (section: SectionKey, list: ImportDraft["achievements"]) =>
    clip(
      section,
      (list ?? [])
        .filter((h) => str(h.title) || str(h.description) || str(h.organization))
        .map((h) => ({
          id: newId(),
          title: str(h.title) ?? "",
          organization: str(h.organization),
          date: date(h.date),
          description: str(h.description),
        })),
      10,
    );

  const p = draft.personal ?? {};
  const phone = str(p.phone);
  const resume: Resume = {
    schemaVersion: RESUME_SCHEMA_VERSION,
    personal: {
      fullName: str(p.fullName) ?? "",
      headline: str(p.headline),
      email: str(p.email) ?? "",
      phone: phone ? normalizePhone(phone) : undefined,
      city: str(p.city),
      state: str(p.state),
      links: links("personal", p.links, 6),
    },
    summary: str(draft.summary),
    education: clip(
      "education",
      (draft.education ?? [])
        .filter((e) => str(e.institution) || str(e.degree) || str(e.boardOrUniversity))
        .map((e) => ({
          id: newId(),
          level: e.level ?? guessEducationLevel(e.degree, e.institution),
          institution: str(e.institution) ?? "",
          degree: str(e.degree),
          fieldOfStudy: str(e.fieldOfStudy),
          boardOrUniversity: str(e.boardOrUniversity),
          dates: range("education", e.dates),
          score: mapScore(e.score),
          highlights: strings("education", e.highlights, 5),
        })),
      10,
    ),
    experience: clip(
      "experience",
      (draft.experience ?? [])
        .filter((e) => str(e.role) || str(e.organization) || (e.bullets ?? []).some((b) => b.trim()))
        .map((e) => ({
          id: newId(),
          // No type in the file: left unset, never guessed. The review screen then asks for
          // "Type of work" like a new entry, and the draft fails ResumeSchema until one is
          // chosen (createImportedResume re-validates). A guessed "internship" counted paid
          // work half in the years check.
          type: e.type ?? (undefined as unknown as Experience["type"]),
          role: str(e.role) ?? "",
          organization: str(e.organization) ?? "",
          location: str(e.location),
          remote: false,
          dates: range("experience", e.dates),
          bullets: strings("experience", e.bullets, 8),
        })),
      10,
    ),
    projects: clip(
      "projects",
      (draft.projects ?? [])
        .filter((pr) => str(pr.name) || str(pr.description) || (pr.bullets ?? []).some((b) => b.trim()))
        .map((pr) => {
          // An organization line taken as the description ("PRSM Vision" / "Bluefern"): it's the project's organization.
          const orgLine = !str(pr.organization) && isOrganizationLine(str(pr.description), knownOrgs) ? str(pr.description) : undefined;
          return {
            id: newId(),
            name: str(pr.name) ?? "",
            organization: str(pr.organization) ?? orgLine,
            role: str(pr.role),
            description: orgLine ? undefined : str(pr.description),
            techStack: strings("projects", pr.techStack, 15),
            links: links("projects", pr.links, 3),
            dates: range("projects", pr.dates),
            bullets: strings("projects", pr.bullets, 6),
          };
        }),
      10,
    ),
    skills: clip(
      "skills",
      (draft.skills ?? [])
        .map((g) => ({ id: newId(), category: str(g.category) ?? "Skills", skills: strings("skills", g.skills, 25) }))
        .filter((g) => g.skills.length > 0),
      10,
    ),
    certifications: clip(
      "certifications",
      (draft.certifications ?? [])
        .filter((c) => str(c.name))
        .map((c) => ({
          id: newId(),
          name: str(c.name) ?? "",
          issuer: str(c.issuer),
          date: date(c.date),
          credentialUrl: str(c.credentialUrl) ? normalizeUrl(c.credentialUrl!) : undefined,
        })),
      10,
    ),
    achievements: highlights("achievements", draft.achievements),
    positionsOfResponsibility: highlights("positionsOfResponsibility", draft.positionsOfResponsibility),
    extracurriculars: highlights("extracurriculars", draft.extracurriculars),
    languages: clip(
      "languages",
      (draft.languages ?? [])
        .filter((l) => str(l.name))
        .map((l) => ({ id: newId(), name: str(l.name) ?? "", proficiency: l.proficiency ?? undefined })),
      10,
    ),
    meta: newResumeMeta(),
  };
  return { resume, stats };
}

function mapScore(score: NonNullable<ImportDraft["education"]>[number]["score"]): Education["score"] {
  if (!score) return undefined;
  if (score.type === "grade") {
    const value = String(score.value).trim();
    return value ? { type: "grade", value } : undefined;
  }
  const value = typeof score.value === "number" ? score.value : Number(String(score.value).replace(/[%\s]/g, ""));
  if (!Number.isFinite(value) || value < 0) return undefined;
  if (score.type === "percentage") return value <= 100 ? { type: "percentage", value } : undefined;
  // The scale is never guessed: without an explicit "/ 4" it's the schema default, 10.
  const outOf = score.outOf && score.outOf > 0 ? score.outOf : 10;
  return { type: "cgpa", value, outOf };
}
