import { effectiveStyle } from "../format/original-layout";
import { z } from "zod";
import { findResumePlaceholders } from "../edits/placeholders";
import { ResumeSchema, SectionKeySchema, TemplateIdSchema, type Resume, type SectionKey } from "../schemas/resume";
import { STRENGTH_HINTS_SHOWN, scoreStrength } from "../strength/score";

/**
 * `resumes.card`: everything a dashboard card shows, computed on the server on
 * every write (save, create, duplicate, import), so the dashboard never selects
 * `data`. Bump CARD_VERSION whenever the card's shape or the strength rules
 * change: older cards are then recomputed lazily on the next dashboard load
 * (the same path as a missing card).
 */
export const CARD_VERSION = 1;

/** Target size of `thumb` (bytes of JSON); the DB caps the whole card at 16 KB. */
export const CARD_THUMB_MAX_BYTES = 6000;

const HintSchema = z.object({
  id: z.string().max(40),
  text: z.string().max(120),
  target: z.union([z.literal("personal"), z.literal("analysis"), SectionKeySchema]),
  points: z.number().int().min(1).max(100),
});

export const ResumeCardSchema = z.object({
  v: z.number().int(),
  strength: z.number().int().min(0).max(100),
  band: z.enum(["strong", "good", "needs_work"]),
  hints: z.array(HintSchema).max(STRENGTH_HINTS_SHOWN),
  placeholders: z.number().int().min(0),
  /** The first placeholder's text ("[X]%"), for the download warning. */
  firstPlaceholder: z.string().max(20).nullable(),
  templateId: TemplateIdSchema,
  /** `layoutKey(resume)` when the card was built: stored page breaks count only with the same key. */
  layoutKey: z.string().max(64),
  /** A trimmed copy of the resume: about page 1, without its font (thumbnails use the app font). */
  thumb: ResumeSchema,
});
export type ResumeCard = z.output<typeof ResumeCardSchema>;

/** Builds the card for a schema-valid resume. `layoutKey` comes from @jobtechuko/templates. */
export function buildResumeCard(resume: Resume, layoutKey: string): ResumeCard {
  const strength = scoreStrength(resume);
  const placeholders = findResumePlaceholders(resume);
  return {
    v: CARD_VERSION,
    strength: strength.score,
    band: strength.band,
    hints: strength.hints.slice(0, STRENGTH_HINTS_SHOWN).map(({ id, text, target, points }) => ({ id, text, target, points })),
    placeholders: placeholders.length,
    firstPlaceholder: placeholders[0]?.token ?? null,
    templateId: resume.meta.templateId,
    layoutKey,
    thumb: thumbResume(resume),
  };
}

/** A stored card, or null when it is missing, malformed or from an older CARD_VERSION (recompute it). */
export function readResumeCard(raw: unknown): ResumeCard | null {
  const parsed = ResumeCardSchema.safeParse(raw);
  return parsed.success && parsed.data.v === CARD_VERSION ? parsed.data : null;
}

const clip = (s: string | undefined, max: number) => (s && s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s);

/** Per section: how many items a thumbnail keeps (more never shows on page 1). */
const THUMB_ITEMS: Readonly<Record<Exclude<SectionKey, "summary">, number>> = Object.freeze({
  education: 4,
  experience: 2,
  projects: 2,
  skills: 4,
  certifications: 3,
  achievements: 2,
  positionsOfResponsibility: 2,
  extracurriculars: 2,
  languages: 4,
});

/**
 * About the first page of the resume, small enough to store with the card:
 * fewer items, at most two bullets each, shorter text; then whole sections are
 * dropped from the end until it fits CARD_THUMB_MAX_BYTES. The thumbnail is
 * cropped to one A4 page, so what's trimmed is mostly below its fold. Still a
 * valid resume (it renders with the real template). The font setting is
 * dropped: thumbnails use the app font, which is already loaded.
 */
export function thumbResume(resume: Resume): Resume {
  const bullets = (list: readonly string[]) => list.slice(0, 2).map((b) => clip(b, 160)!);
  // "Your original layout" is baked in (its options as plain settings), so the card needn't carry the profile.
  const { font: _font, originalLayout: _original, useOriginalLayout: _on, ...style } = effectiveStyle(resume.meta.style) ?? {};
  void _font;
  void _original;
  void _on;
  const thumb: Resume = {
    ...resume,
    summary: clip(resume.summary, 300),
    education: resume.education.slice(0, THUMB_ITEMS.education).map((e) => ({ ...e, highlights: e.highlights.slice(0, 1).map((h) => clip(h, 120)!) })),
    experience: resume.experience.slice(0, THUMB_ITEMS.experience).map((e) => ({ ...e, bullets: bullets(e.bullets) })),
    projects: resume.projects
      .slice(0, THUMB_ITEMS.projects)
      .map((p) => ({ ...p, description: clip(p.description, 160), techStack: p.techStack.slice(0, 6), bullets: bullets(p.bullets) })),
    skills: resume.skills.slice(0, THUMB_ITEMS.skills).map((g) => ({ ...g, skills: g.skills.slice(0, 10) })),
    certifications: resume.certifications.slice(0, THUMB_ITEMS.certifications),
    achievements: resume.achievements.slice(0, THUMB_ITEMS.achievements).map(shortHighlight),
    positionsOfResponsibility: resume.positionsOfResponsibility.slice(0, THUMB_ITEMS.positionsOfResponsibility).map(shortHighlight),
    extracurriculars: resume.extracurriculars.slice(0, THUMB_ITEMS.extracurriculars).map(shortHighlight),
    languages: resume.languages.slice(0, THUMB_ITEMS.languages),
    meta: { ...resume.meta, style: Object.keys(style).length > 0 ? style : undefined },
  };
  // Still too big: drop the last sections (in display order) until it fits.
  const order = [...thumb.meta.sectionOrder];
  while (byteLength(thumb) > CARD_THUMB_MAX_BYTES && order.length > 0) {
    const last = order.pop()!;
    if (last === "summary") thumb.summary = undefined;
    else (thumb as Record<string, unknown>)[last] = [];
  }
  return thumb;
}

function shortHighlight<T extends { description?: string }>(h: T): T {
  return { ...h, description: clip(h.description, 120) };
}

/** UTF-8 length of the JSON (no TextEncoder: this package also runs in React Native). */
function byteLength(value: unknown): number {
  const json = JSON.stringify(value);
  let n = 0;
  for (let i = 0; i < json.length; i++) {
    const c = json.charCodeAt(i);
    if (c < 0x80) n += 1;
    else if (c < 0x800) n += 2;
    else if (c >= 0xd800 && c < 0xdc00) {
      n += 4; // surrogate pair: one 4-byte character
      i++;
    } else n += 3;
  }
  return n;
}
