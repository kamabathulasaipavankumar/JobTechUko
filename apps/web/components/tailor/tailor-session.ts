import {
  JD_MAX_CHARS,
  JobExtractionSchema,
  StoredSuggestionSchema,
  TAILOR_MAX_PROPOSALS,
  TailorJobSchema,
  UserSkillsSchema,
} from "@jobtechuko/shared";
import { z } from "zod";

/**
 * What the editor's Tailoring mode keeps in sessionStorage (this tab only)
 * so a reload doesn't lose a match or the proposals a tailoring already paid
 * for, nor what the student accepted. Cleared after saving. Plain module
 * (testable). `step` is from the old three-step page: kept so sessions
 * stored before still parse, and no longer read.
 */
export const TAILOR_STEPS = ["match", "tailor", "save"] as const;
export type TailorStep = (typeof TAILOR_STEPS)[number];

export const TailorSessionSchema = z.object({
  v: z.literal(1),
  step: z.enum(TAILOR_STEPS),
  input: z.object({
    description: z.string().max(JD_MAX_CHARS + 1_000),
    title: z.string().max(400),
    company: z.string().max(400),
  }),
  match: z.object({ job: TailorJobSchema, extraction: JobExtractionSchema, reused: z.boolean() }).nullable(),
  proposals: z
    .object({
      /** The job they were made for: a new match drops them. */
      jobId: z.uuid(),
      suggestions: z.array(StoredSuggestionSchema).max(TAILOR_MAX_PROPOSALS),
      usageId: z.uuid().optional(),
      dropped: z.number().int().min(0),
    })
    .nullable(),
  accepted: z.array(z.object({ id: z.string().max(20), text: z.string().max(2_000).optional() })).max(TAILOR_MAX_PROPOSALS),
  declined: z.array(z.string().max(20)).max(TAILOR_MAX_PROPOSALS),
  /** "I know this": the student's own skills for this session (older sessions have none). */
  userSkills: UserSkillsSchema.default([]),
});
export type TailorSession = z.infer<typeof TailorSessionSchema>;

export const emptySession = (input?: Partial<TailorSession["input"]>): TailorSession => ({
  v: 1,
  step: "match",
  input: { description: input?.description ?? "", title: input?.title ?? "", company: input?.company ?? "" },
  match: null,
  proposals: null,
  accepted: [],
  declined: [],
  userSkills: [],
});

/** New key (not one of the kept `resumora:` ones): per user and base resume. */
export const sessionKey = (userId: string, resumeId: string) => `jobtechuko:tailor:v1:${userId}:${resumeId}`;

/** The stored text, as is (a stable snapshot for useSyncExternalStore). */
export function readSessionRaw(key: string): string | null {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

/** A stored session, or null when there is none or it doesn't parse (an older shape: start over). */
export function parseSession(raw: string | null): TailorSession | null {
  if (!raw) return null;
  try {
    const parsed = TailorSessionSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function writeSession(key: string, session: TailorSession): void {
  try {
    window.sessionStorage.setItem(key, JSON.stringify(session));
  } catch {
    // Storage full or blocked: the page still works, a reload just starts over.
  }
}

export function clearSession(key: string): void {
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    // nothing to do
  }
}
