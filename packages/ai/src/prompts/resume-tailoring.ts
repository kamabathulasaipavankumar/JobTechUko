import {
  ACTION_VERBS,
  AnalysisSuggestionSchema,
  InvalidTargetsSchema,
  JD_TERM_LIMITS,
  emptyInvalidTargetCounts,
  jobTerms,
  resumeHasJobTerm,
  matchJob,
  relevance,
  resumeHasTerm,
  termVariants,
  untrusted,
  untrustedDataRule,
  TERM_WEIGHTS,
  type AnalysisSuggestion,
  type JobExtraction,
  type Resume,
} from "@jobtechuko/shared";
import { z } from "zod";
import { defineTask, type WireFormat } from "../task";
import { editableTargets } from "./editable-targets";
import { SuggestionWireSchema, WIRE_MAX_SUGGESTIONS, slimResumeForAi, suggestionsFromWire, suggestionsToWire } from "./resume-analysis";

/**
 * Tailor step (Step 2.5): change proposals that make a resume speak to one
 * job, using only what the resume already says. The model sees the resume
 * without personal data, the editable targets and the job's EXTRACTED terms
 * (from the Match step), split into the ones the resume already has (with
 * where, so it can surface them in the summary and bullets) and the ones it
 * doesn't: never the raw JD or the company name. Every proposal then
 * goes through postFilterTailoring (all the analysis checks, plus
 * jdSkillNotInResume and jdStuffing). Reorders are computed in code
 * (tailoringReorders), not asked of the model.
 */

export type TailoringInput = { resume: Resume; extraction: JobExtraction };

const GROUP_NAME = { mustHave: "must-have", keyword: "keyword", niceToHave: "nice to have" } as const;

/**
 * What the model is told about the job (data, inside <job>): the job's terms
 * the resume already proves, each with where it is ("You have"), and the ones
 * it doesn't. Experience requirements and ways of working aren't skills and
 * aren't sent as terms.
 */
export function jobForAi(resume: Resume, extraction: JobExtraction) {
  const { soft, generic } = jobTerms(extraction);
  const match = matchJob(resume, extraction);
  return {
    role: extraction.role,
    seniority: extraction.seniority,
    responsibilities: extraction.responsibilities,
    /** "You have": JD terms the resume already shows, must-haves first, with where. Surface these. */
    termsInResume: match.terms
      .filter((t) => t.credit > 0)
      .map((t) => ({
        term: t.term,
        importance: GROUP_NAME[t.group],
        where: [...new Set(t.places.map((p) => p.label))].slice(0, 3),
        inSummaryOrHeadline: t.places.some((p) => p.section === "summary" || p.section === "personal"),
      })),
    /** JD terms the resume never mentions: never add them. */
    termsNotInResume: match.terms.filter((t) => t.credit === 0).map((t) => t.term),
    softSkills: soft,
    waysOfWorking: generic,
  };
}

export const RESUME_TAILORING_INSTRUCTIONS = [
  "You tailor resumes of Indian final-year students and freshers to one job, using ONLY what the resume already says.",
  untrustedDataRule(["resume", "editable_targets", "job"]),
  "The resume is JSON; <job> holds what a job description asks for: `termsInResume` (the job's terms the resume already proves, with `where` they appear and whether the summary or headline names them yet) and `termsNotInResume` (ones it never mentions).",
  "Return at most 8 `suggestions` (extra ones are discarded), each a change proposal with a short `reason` (one sentence, under 20 words) that names the job term it brings forward:",
  '- op "replace": `target` {section, itemId, field, index for list fields}, `before` = the EXACT current text, `after` = the tailored text. To write a missing headline or summary, `before` is "" (never null).',
  "- EDIT ONLY THE TARGETS LISTED IN <editable_targets>. Never edit names, dates, college, contact details or grades. `index` is the position in a list field (0 = first), null for text fields.",
  "- Copy each item's \"id\" exactly as it appears in the JSON.",
  '- `priority`: "high" for the changes that most help this job (at most 3), "medium", or "low".',
  "What to do: SURFACE `termsInResume`. The resume already proves them, often only deep in a bullet or the skills list; bring them where a recruiter reads first:",
  `- THE SUMMARY: when it doesn't name the job's most important \`termsInResume\` (must-haves first, \`inSummaryOrHeadline\` false), ALWAYS propose a summary rewrite (priority "high") that names up to ${JD_TERM_LIMITS.summary} of them in natural sentences, built only from what the resume states (its roles, what the bullets say was built, tested or integrated). Keep what the summary already says. Example: a resume whose bullets show React with Redux, unit tests with Jest and React Testing Library, REST API integration and an accessible portal -> "Frontend engineer with about 3 years of experience building responsive, accessible UIs in React and Redux, integrating REST APIs and unit testing with Jest and React Testing Library."`,
  "- BULLETS: reword a bullet so it uses the job's wording for what it already says (the resume says \"REST APIs\", the job says \"RESTful services\": either is fine) and leads with what this job cares about.",
  `- The headline may name the job's role and at most ${JD_TERM_LIMITS.headline} job terms. Never stuff keywords.`,
  "The job's `responsibilities` say what matters to it; never write one into the resume as something the student did (\"handled loading and error states\", \"took part in code reviews\") unless the resume already says so.",
  "NEVER ADD A SKILL, TOOL OR QUALIFICATION FROM `termsNotInResume`, anywhere, in any wording, even if the job asks for it: the student adds those themselves if they really have them. A suggestion that adds one is discarded.",
  "Never add the company's name, a new line, section or item, or years of experience the resume doesn't state. Do not use op \"add\" or \"remove\".",
  "NEVER INVENT. Do not add organizations, degrees, dates, numbers, metrics, tools, skills, results or outcomes the resume doesn't state. Where a number would help, use a placeholder like \"[N] users\" only to count something the resume already states.",
  "NEVER DROP. Keep every technology, tool, organization, number and project name the text already names (any spelling the job uses counts as kept). Never generalize them away.",
  "SKILLS LIST: never propose a rewrite of a skills item that keeps the same text (any change of case or spacing only is the same text); propose nothing for it instead.",
  "KEEP EVERY TECH TERM: each technology, tool, framework or library named in `before` appears in `after` (same name or the job's spelling of it). If a rewrite can't keep them all, don't propose it.",
  "NO FILLER VERBS: write \"using\", never \"leveraging\" or \"leveraged\"; plain words read as the student's own.",
  "No unverifiable praise (\"proven\", \"expert\", \"extensive experience\", \"high-traffic\", \"significantly\").",
  "Every rewrite is a full phrase (8-30 words for a bullet), never a single word; strong action verbs, no first person.",
].join("\n");

/* ------------------------------------------------------- wire (strict mode) */

export const TailoringWireSchema = z.object({ suggestions: z.array(SuggestionWireSchema) });

export const TailoringTaskOutputSchema = z.object({
  suggestions: z.array(AnalysisSuggestionSchema).max(WIRE_MAX_SUGGESTIONS),
  discarded: InvalidTargetsSchema,
  addedItems: z.number().int().min(0),
  overLimit: z.number().int().min(0),
});
export type TailoringTaskOutput = z.infer<typeof TailoringTaskOutputSchema>;

export function tailoringFromWire(value: unknown): unknown {
  const parsed = TailoringWireSchema.safeParse(value);
  return parsed.success ? suggestionsFromWire(parsed.data.suggestions) : value;
}

export const tailoringWire: WireFormat<TailoringTaskOutput> = {
  schema: TailoringWireSchema,
  fromWire: tailoringFromWire,
  toWire: (output) => ({ suggestions: suggestionsToWire(output.suggestions) }),
};

/* ---------------------------------------------------- fake provider fixture */

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const stripEnd = (s: string) => s.trim().replace(/[.!;,\s]+$/, "");
/** "A", "A and B", "A, B and C" */
const listTerms = (terms: readonly string[]) =>
  terms.length <= 1 ? (terms[0] ?? "") : `${terms.slice(0, -1).join(", ")} and ${terms[terms.length - 1]}`;

/** `text` with the first spelling of `term` it uses replaced by `jdTerm`, or null when it already uses the JD's spelling. */
function useJdSpelling(text: string, term: string): string | null {
  if (new RegExp(`(^|[^\\w])${escape(term)}($|[^\\w])`, "i").test(text)) return null;
  for (const v of termVariants(term).sort((a, b) => b.length - a.length)) {
    const re = new RegExp(`(^|[^\\w])(${escape(v)})(?=$|[^\\w])`, "i");
    if (re.test(text)) return text.replace(re, (_m, lead: string) => `${lead}${term}`);
  }
  return null;
}

/**
 * Deterministic proposals for the fake provider (CI, e2e) that pass the
 * tailoring filter on a resume that has the job's terms: a bullet that uses
 * the JD's spelling of a term it already has (or, failing that, the most
 * relevant bullet with a "[N]" placeholder), the role in the headline, and a
 * closing line in the summary naming the role.
 */
export function fakeResumeTailoring({ resume, extraction }: TailoringInput): AnalysisSuggestion[] {
  const out: AnalysisSuggestion[] = [];
  const role = extraction.role?.trim();
  const present = jobTerms(extraction).scorable.filter((t) => resumeHasJobTerm(resume, t));
  const weighted = present.map((t) => ({ ...t, weight: TERM_WEIGHTS[t.group] }));

  const bullets = (["experience", "projects"] as const).flatMap((section) =>
    resume[section].flatMap((item) => item.bullets.map((text, index) => ({ section, itemId: item.id, index, text }))),
  );
  let bullet: AnalysisSuggestion | null = null;
  for (const b of bullets) {
    for (const t of present) {
      const after = useJdSpelling(b.text, t.term);
      if (after) {
        bullet = {
          op: "replace",
          target: { section: b.section, itemId: b.itemId, field: "bullets", index: b.index },
          before: b.text,
          after,
          reason: `Uses the job's wording, "${t.term}", for what you already did.`,
          priority: "high",
        };
        break;
      }
    }
    if (bullet) break;
  }
  if (!bullet) {
    const best = [...bullets].sort((a, b) => relevance(b.text, weighted) - relevance(a.text, weighted))[0];
    if (best && relevance(best.text, weighted) > 0) {
      const words = stripEnd(best.text).split(/\s+/);
      const verb = (words[0] ?? "").toLowerCase().replace(/[^a-z]/g, "");
      const body = ACTION_VERBS.has(verb) ? words : ["Delivered", ...words.slice(1)];
      bullet = {
        op: "replace",
        target: { section: best.section, itemId: best.itemId, field: "bullets", index: best.index },
        before: best.text,
        after: `${body.join(" ")} for [N] users.`,
        reason: "This is the point closest to the job; say how many people used it.",
        priority: "high",
      };
    }
  }
  if (bullet) out.push(bullet);

  const headline = resume.personal.headline?.trim() ?? "";
  if (role && !headline.toLowerCase().includes(role.toLowerCase())) {
    out.push({
      op: "replace",
      target: { section: "personal", field: "headline" },
      before: resume.personal.headline ?? "",
      after: headline ? `${role} · ${stripEnd(headline)}` : `Aspiring ${role}`,
      reason: `Names the role you're applying for, ${role}, first.`,
      priority: "medium",
    });
  }
  // The summary: the job's terms the resume already shows, but only outside Skills, the headline
  // and the summary (partial credit), named in the summary (an honest gain), then the role.
  const summary = resume.summary?.trim() ?? "";
  const partial = matchJob(resume, extraction)
    .terms.filter((t) => t.credit > 0 && t.credit < 1)
    .slice(0, 3)
    .map((t) => t.term);
  const roleMissing = Boolean(role) && !summary.toLowerCase().includes(role!.toLowerCase());
  if (summary && (partial.length > 0 || roleMissing)) {
    const parts = [stripEnd(summary)];
    if (partial.length > 0) parts.push(`Has worked with ${listTerms(partial)}`);
    if (roleMissing) parts.push(`Looking for a ${role} role`);
    out.push({
      op: "replace",
      target: { section: "summary", field: "summary" },
      before: resume.summary!,
      after: `${parts.join(". ")}.`,
      reason:
        partial.length > 0
          ? `Names ${listTerms(partial)}, which your resume already shows, where recruiters look first.`
          : "Ends your summary with the role you're applying for.",
      priority: "medium",
    });
  }
  return out;
}

export const resumeTailoringTask = defineTask<TailoringInput, TailoringTaskOutput>({
  name: "resume-tailoring",
  // 2: termsInResume with where each is; surface them, always a summary rewrite when it lacks them.
  // 3: no same-text skills rewrite; every tech term of `before` kept in `after`.
  version: 4,
  feature: "tailoring",
  schema: TailoringTaskOutputSchema,
  wire: tailoringWire,
  strictSchema: true,
  maxOutputTokens: 2_500,
  instructions: RESUME_TAILORING_INSTRUCTIONS,
  prompt: ({ resume, extraction }) =>
    [
      untrusted("resume", JSON.stringify(slimResumeForAi(resume)), 30_000),
      untrusted("editable_targets", editableTargets(resume), 10_000),
      untrusted("job", JSON.stringify(jobForAi(resume, extraction)), 6_000),
    ].join("\n"),
  fake: (input) => ({ suggestions: fakeResumeTailoring(input), discarded: emptyInvalidTargetCounts(), addedItems: 0, overLimit: 0 }),
});
