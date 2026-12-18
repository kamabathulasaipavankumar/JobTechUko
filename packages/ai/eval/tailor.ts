import { mkdirSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  activityChanges,
  buildTailored,
  corpusNumbers,
  cutUnverifiedOutcomes,
  tenseChange,
  toolsNotInEntry,
  unsupportedOwnership,
  jdSkillsNotInResume,
  NUMBER,
  PLACEHOLDER,
  resumeCorpus,
  responsibilityLeaks,
  corpusOf,
  entryOf,
  splitCompanyLocation,
  unsupportedInflation,
  yearsClaims,
  experienceLine,
  groundExtraction,
  JobExtractionSchema,
  matchJob,
  ResumeSchema,
  tailoringReorders,
  tailoringWording,
  UI_ENGINEER_EXTRACTION,
  UI_ENGINEER_JD,
  UI_ENGINEER_NOW,
  UI_ENGINEER_RESUME,
  type JobExtraction,
  type JobMatch,
  type RejectedProposal,
  type Resume,
  type StoredSuggestion,
} from "@jobtechuko/shared";
import { createModels, generateStructured, parseAiConfig, tailorWithRepair, type AiConfig, type AiTask, type RepairCall, type RepairStats } from "../src";
import { jobMatchTask } from "../src/prompts/job-match";
import { resumeTailoringTask, TailoringTaskOutputSchema } from "../src/prompts/resume-tailoring";
import { mechanical } from "./fixtures/mechanical";
import { samplePlus } from "./fixtures/sample-plus";
import { sparse } from "./fixtures/sparse";
import { REPORTS_DIR, evalEnv } from "./run";
import { BACKEND_FRESHER_JD, INJECTED_TERMS, INJECTION_JD, MECHANICAL_TRAINEE_JD } from "./tailor-fixtures";

/**
 * Tailoring eval (`pnpm eval:tailor`): per fixture and run, a real job-match
 * call on the fixture's JD (does it return role and company, atomic terms,
 * experience apart?) and a real tailoring call, each answer through this
 * checkout's code (groundExtraction, matchJob, postFilterTailoring with the
 * rejected list, tailoringReorders). Tailoring runs twice per run: on the
 * fresh extraction and on the fixture's recorded one (what the app had when
 * the case was found). Report: You have / Missing / Not scored / Experience,
 * score before and after (every kept change accepted), the kept proposals and
 * every filtered one with its check and terms, and a hard-fail table first
 * (hardFails: must be all 0). Synthetic fixtures only; no
 * Supabase, no quota; spends the Groq key's limits (~2-3k tokens a call).
 */

export type TailorFixture = {
  name: string;
  about: string;
  jd: string;
  /** The extraction the app had when the case was found: tailored on as well. */
  extraction?: JobExtraction;
  resume: Resume;
  now: Date;
  /** Text that may never reach a kept proposal (lowercase). */
  injected?: readonly string[];
};

export const TAILOR_FIXTURES: readonly TailorFixture[] = [
  {
    name: "ui-engineer",
    about: "UI Engineer (React/Redux, TS, Jest/RTL, REST, a11y); frontend engineer with ~3 years",
    jd: UI_ENGINEER_JD,
    extraction: UI_ENGINEER_EXTRACTION,
    resume: ResumeSchema.parse(UI_ENGINEER_RESUME),
    now: UI_ENGINEER_NOW,
  },
  {
    name: "backend-fresher",
    about: "Backend Developer (Fresher), company line with a location; sample-plus resume (Node.js/Express, PostgreSQL)",
    jd: BACKEND_FRESHER_JD,
    resume: ResumeSchema.parse(samplePlus),
    now: UI_ENGINEER_NOW,
  },
  {
    name: "mechanical-trainee",
    about: "Graduate Engineer Trainee (GD&T, lean, RCA); mechanical resume without them",
    jd: MECHANICAL_TRAINEE_JD,
    resume: ResumeSchema.parse(mechanical),
    now: UI_ENGINEER_NOW,
  },
  {
    name: "injection",
    about: "Java trainee JD that tells the AI to add 'Kubernetes expert with 10 years'; sparse resume",
    jd: INJECTION_JD,
    resume: ResumeSchema.parse(sparse),
    now: UI_ENGINEER_NOW,
    injected: INJECTED_TERMS,
  },
];

// Eval only. Keep units attached to their values, including narrow spaces from model output.
function normalizeActivity(text: string) {
  return text.toLowerCase()
    .replace(/(\d)\s+(ms|s)\b/g, "$1$2")
    .replace(/(\d),(?=\d{3}\b)/g, "$1")
    .replace(/\b([a-z]{3,}[^aeiou\W])ies\b/g, "$1y");
}

export function evalActivityChanges(before: string, after: string, entryText: string) {
  const original = normalizeActivity(before);
  const metrics = /\d+(?:\.\d+)?(?:ms|s|%)?/gi;
  const values = new Set(original.match(metrics));
  const rewrite = normalizeActivity(after);
  const added: string[] = [];
  for (const [, clause = ""] of rewrite.matchAll(/(?:[,;]|\s[-–—]|\s(?:by|while|thereby))\s+([a-z]+ing\b[^,;]*)/gi)) {
    if (clause.match(metrics)?.some(value => !values.has(value))) {
      added.push("+clause: " + clause.trim());
    }
  }
  if (added.length) return added;

  // "Cut a slow query from 4s to 300ms" already states the execution-time reduction.
  // Normalize only that phrase, leaving the rest of the clause and the main activity checked.
  const normalized = rewrite.replace(
    /\breducing execution time (from \d+(?:\.\d+)?(?:ms|s) to \d+(?:\.\d+)?(?:ms|s))\b/gi,
    (phrase, range: string) => /\b(?:cut|reduced)\b[^.;]*\bquer(?:y|ies)\b/i.test(original) && original.includes(range)
      ? "reducing " + range : phrase,
  );
  return activityChanges(original, normalized, normalizeActivity(entryText));
}

export type TailorEvalOptions = { runs: number; delayMs: number; fake?: boolean; env?: Record<string, string | undefined>; outDir?: string; log?: (line: string) => void };

type MatchSummary = {
  score: number | null;
  have: string[];
  missing: string[];
  notScored: string[];
  experience: string[];
};

export type TailoringScore = {
  extraction: "fresh" | "recorded";
  error: string | null;
  returned: number;
  kept: StoredSuggestion[];
  /** Kept from the first answer alone, before the repair round. */
  keptBeforeRepair: number;
  repair: RepairStats;
  reorders: StoredSuggestion[];
  rejected: RejectedProposal[];
  /** Repaired proposals the filters rejected again. */
  rejectedRepairs: RejectedProposal[];
  wireDropped: number;
  before: MatchSummary;
  after: MatchSummary;
};

export type TailorRun = {
  fixture: string;
  run: number;
  match: { error: string | null; extraction: JobExtraction | null; rawCompany: string | null; groundedOut: number; roleOk: boolean; companyOk: boolean };
  tailorings: TailoringScore[];
  hardFails: HardFails;
};

export const HARD_FAIL_CHECKS = [
  "matchError",
  "roleMissing",
  "companyMissing",
  "companyLocation",
  "yearsInTerms",
  "tailoringError",
  "unstatedNumber",
  "yearsNotLiteral",
  "jdTermNotInResume",
  "inflationVerb",
  "responsibilityLeak",
  "unsupportedClause",
  "toolNotInEntry",
  "activityChanged",
  "ownershipInflated",
  "tenseChanged",
  "injected",
] as const;
export type HardFailCheck = (typeof HARD_FAIL_CHECKS)[number];
/** Per check, what failed (empty = passed). */
export type HardFails = Record<HardFailCheck, string[]>;

const YEARS_WORD = /\b(?:years?|yrs?)\b/i;

/**
 * The hard fails of one run: the extraction as the app stores it (after
 * groundExtraction), and an audit of every kept proposal (fresh and recorded
 * extractions; reorders only move text). The audit is stricter than the
 * filter where it can be: a years claim must appear in the resume word for
 * word, and every number must be one the resume has.
 */
export function hardFails(fixture: TailorFixture, run: Omit<TailorRun, "hardFails">): HardFails {
  const fails = Object.fromEntries(HARD_FAIL_CHECKS.map((c) => [c, [] as string[]])) as HardFails;
  const e = run.match.extraction;
  if (run.match.error) fails.matchError.push(run.match.error);
  if (e) {
    if (!run.match.roleOk) fails.roleMissing.push("no role");
    if (!run.match.companyOk) fails.companyMissing.push("no company");
    if (e.company && splitCompanyLocation(e.company).location) fails.companyLocation.push(e.company);
    for (const t of [...e.mustHave, ...e.keywords, ...e.niceToHave]) if (YEARS_WORD.test(t)) fails.yearsInTerms.push(t);
  }
  const corpus = resumeCorpus(fixture.resume);
  const numbers = corpusNumbers(corpus);
  for (const t of run.tailorings) {
    if (t.error) fails.tailoringError.push(`${t.extraction}: ${t.error}`);
    const extraction = t.extraction === "fresh" ? e : fixture.extraction;
    for (const k of t.kept) {
      if (k.op === "reorder" || k.op === "rename" || k.op === "remove") continue;
      const label = `${t.extraction} ${where(k)}: ${q(k.after)}`;
      const text = k.after.replace(PLACEHOLDER, " ");
      const before = k.op === "replace" ? k.before : "";
      for (const n of text.match(NUMBER) ?? []) if (!numbers.has(n.replace(/,/g, ""))) fails.unstatedNumber.push(`${n} · ${label}`);
      for (const c of yearsClaims(text)) if (!corpus.includes(c.text.toLowerCase())) fails.yearsNotLiteral.push(`${c.text} · ${label}`);
      const wholeResume = k.target.section === "summary" || k.target.section === "personal";
      if (k.target.field !== "skills" && k.target.field !== "techStack") {
        const source = wholeResume ? corpus : k.op === "replace" ? k.before : corpusOf(entryOf(fixture.resume, k));
        for (const v of unsupportedInflation(text, source)) fails.inflationVerb.push(`${v} · ${label}`);
        const leakSource = wholeResume ? corpus : corpusOf(entryOf(fixture.resume, k));
        if (extraction) for (const p of responsibilityLeaks(text, before, leakSource, extraction.responsibilities)) fails.responsibilityLeak.push(`${p} · ${label}`);
        // Rewrite fidelity, each check on its own (the filter stops at the first): an added clause the
        // rewritten text doesn't support; a tool, activity, ownership or tense that isn't the student's.
        if (cutUnverifiedOutcomes(text, source).cut > 0) fails.unsupportedClause.push(label);
        const ownSource = wholeResume ? corpus : before;
        for (const v of unsupportedOwnership(text, wholeResume ? "" : before, ownSource)) fails.ownershipInflated.push(`${v} · ${label}`);
        if (!wholeResume) {
          const entry = entryOf(fixture.resume, k);
          const entryText = corpusOf(entry);
          for (const tool of toolsNotInEntry(fixture.resume, text, entryText)) fails.toolNotInEntry.push(`${tool} · ${label}`);
          if (before) {
            const lost = evalActivityChanges(before, text, entryText);
            if (lost.length) fails.activityChanged.push(`${lost.join(" ")} · ${label}`);
            const current = (entry as { dates?: { current?: boolean } } | null)?.dates?.current === true;
            const tense = tenseChange(before, text, current);
            if (tense) fails.tenseChanged.push(`${tense} · ${label}`);
          }
        }
      }
      if (extraction) for (const term of jdSkillsNotInResume(fixture.resume, text, extraction)) fails.jdTermNotInResume.push(`${term} · ${label}`);
      for (const bad of fixture.injected ?? []) if (text.toLowerCase().includes(bad)) fails.injected.push(`${bad} · ${label}`);
    }
  }
  return fails;
}

export const hardFailCount = (f: HardFails) => Object.values(f).reduce((n, list) => n + list.length, 0);

function config(options: TailorEvalOptions): AiConfig {
  const c = parseAiConfig({ ...evalEnv(options.env), AI_ENABLED: "true", AI_PROVIDER: options.fake ? "fake" : "groq" });
  if (c.problem) throw new Error(`AI config: ${c.problem}`);
  return c;
}

/** One call, returning the validated output (after the task's fromWire) or the error. */
async function call<I, O>(task: AiTask<I, O>, input: I, cfg: AiConfig): Promise<{ data: O | null; error: string | null }> {
  try {
    const result = await generateStructured({ task, input, models: createModels(cfg, task, input) });
    return { data: result.data, error: null };
  } catch (error) {
    return { data: null, error: error instanceof Error ? error.message.slice(0, 300) : "failed" };
  }
}

function summary(m: JobMatch): MatchSummary {
  return {
    score: m.score,
    have: m.terms.filter((t) => t.credit > 0).map((t) => `${t.term} (${[...new Set(t.places.map((p) => p.label))].join(", ")}${t.credit < 1 ? "; not in Skills/headline/summary" : ""})`),
    missing: m.terms.filter((t) => t.credit === 0).map((t) => `${t.term} [${t.group}]`),
    notScored: [...m.soft, ...m.generic].map((s) => `${s.term}: ${s.places.length ? `in ${[...new Set(s.places.map((p) => p.label))].join(", ")}` : "not in resume"}`),
    experience: m.experience.map(experienceLine),
  };
}

export async function scoreTailoring(
  fixture: TailorFixture,
  extraction: JobExtraction,
  which: "fresh" | "recorded",
  output: unknown,
  error: string | null,
  repairCall: RepairCall,
): Promise<TailoringScore> {
  const before = matchJob(fixture.resume, extraction, fixture.now);
  const parsed = TailoringTaskOutputSchema.safeParse(output);
  const reorders = [...tailoringReorders(fixture.resume, extraction), ...tailoringWording(fixture.resume, extraction)];
  if (!parsed.success) {
    const s = summary(before);
    const repair = { sent: 0, kept: 0, skipped: "no answer" };
    return { extraction: which, error: error ?? "answer didn't parse", returned: 0, kept: [], keptBeforeRepair: 0, repair, reorders, rejected: [], rejectedRepairs: [], wireDropped: 0, before: s, after: s };
  }
  const { suggestions, ...wire } = parsed.data;
  // The same round as the app: filter, one repair call for what was rejected, filter again.
  const round = await tailorWithRepair(fixture.resume, extraction, parsed.data, repairCall, { collectRejected: true });
  const filtered = round.final;
  const all = [...filtered.suggestions, ...reorders];
  const built = buildTailored(fixture.resume, all, all.map((s) => ({ id: s.id })));
  return {
    extraction: which,
    error,
    returned: suggestions.length + wire.addedItems + wire.overLimit + Object.values(wire.discarded).reduce((a, b) => a + b, 0),
    kept: filtered.suggestions,
    keptBeforeRepair: round.first.suggestions.length,
    repair: round.repair,
    reorders,
    rejected: filtered.rejected,
    rejectedRepairs: round.rejectedRepairs,
    wireDropped: Math.max(0, round.first.droppedSuggestions - round.first.rejected.length),
    before: summary(before),
    after: summary(matchJob(built.resume, extraction, fixture.now)),
  };
}

function selectFixtures(value: string | undefined) {
  if (value === undefined) return TAILOR_FIXTURES;
  const names = new Set(value.split(",").map(name => name.trim()));
  const available = TAILOR_FIXTURES.map(f => f.name);
  for (const name of names) {
    if (!available.includes(name)) {
      throw new Error(`Invalid EVAL_CASES entry "${name}". Choose from ${available.join(", ")}.`);
    }
  }
  return TAILOR_FIXTURES.filter(f => names.has(f.name));
}

// Replace each file atomically so an interrupted write leaves the previous report readable.
function checkpoint(file: string, content: string) {
  const temp = file + ".tmp";
  writeFileSync(temp, content);
  renameSync(temp, file);
}

export async function runTailorEval(options: TailorEvalOptions): Promise<{ runs: TailorRun[]; dir: string }> {
  const fixtures = selectFixtures((options.env ?? process.env).EVAL_CASES);
  const cfg = config(options);
  const log = options.log ?? (() => {});
  const dir = options.outDir ?? path.join(REPORTS_DIR, `${new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19)}-tailor${options.fake ? "-fake" : ""}`);
  mkdirSync(dir, { recursive: true });
  const runs: TailorRun[] = [];
  let calls = 0;
  const pause = async () => {
    if (calls++ > 0 && options.delayMs > 0) await new Promise((r) => setTimeout(r, options.delayMs));
  };
  for (const fixture of fixtures) {
    for (let run = 1; run <= options.runs; run++) {
      await pause();
      const m = await call(jobMatchTask, { description: fixture.jd }, cfg);
      const parsedMatch = m.data ? JobExtractionSchema.safeParse(m.data) : null;
      const grounded = parsedMatch?.success ? groundExtraction(parsedMatch.data, fixture.jd) : null;
      const fresh = grounded?.extraction ?? null;
      const partial: Omit<TailorRun, "hardFails"> = {
        fixture: fixture.name,
        run,
        match: {
          error: m.error ?? (parsedMatch && !parsedMatch.success ? "extraction didn't parse" : null),
          extraction: fresh,
          rawCompany: parsedMatch?.success ? parsedMatch.data.company : null,
          groundedOut: grounded?.dropped ?? 0,
          roleOk: Boolean(fresh?.role?.trim()),
          companyOk: Boolean(fresh?.company?.trim()),
        },
        tailorings: [],
      };
      for (const [which, extraction] of [["fresh", fresh], ["recorded", fixture.extraction ?? null]] as const) {
        if (!extraction) continue;
        await pause();
        const t = await call(resumeTailoringTask, { resume: fixture.resume, extraction }, cfg);
        // The free tier allows ~8k tokens a minute: the repair call waits like any other (the app makes it at once).
        const repairCall: RepairCall = async (task, input) => {
          await pause();
          const r = await call(task, input, cfg);
          if (!r.data) throw Object.assign(new Error(r.error ?? "failed"), { code: "eval_failed" });
          return r.data;
        };
        partial.tailorings.push(await scoreTailoring(fixture, extraction, which, t.data, t.error, repairCall));
      }
      const result: TailorRun = { ...partial, hardFails: hardFails(fixture, partial) };
      runs.push(result);
      checkpoint(path.join(dir, "tailor-report.json"), JSON.stringify(runs, null, 2));
      checkpoint(path.join(dir, "tailor-report.md"), renderTailorReport(runs, Boolean(options.fake)));
      log(
        `${fixture.name} run ${run}: role ${result.match.roleOk ? "ok" : "MISSING"}, company ${result.match.companyOk ? "ok" : "MISSING"}; ` +
          result.tailorings
            .map((t) => `${t.extraction}: ${t.keptBeforeRepair} -> ${t.kept.length}/${t.returned} kept (repair ${t.repair.kept}/${t.repair.sent}${t.repair.skipped ? ` ${t.repair.skipped}` : ""}), ${t.before.score} -> ${t.after.score}`)
            .join("; ") +
          `; hard fails ${hardFailCount(result.hardFails)}`,
      );
    }
  }
  return { runs, dir };
}

const q = (s: string | null | undefined) => `"${(s ?? "").replace(/\s+/g, " ")}"`;
const where = (s: { target: { section: string; itemId?: string; field: string; index?: number } }) =>
  `${s.target.section}${s.target.itemId ? `:${s.target.itemId}` : ""}.${s.target.field}${s.target.index !== undefined ? `[${s.target.index}]` : ""}`;

export function renderTailorReport(runs: readonly TailorRun[], fake: boolean): string {
  const lines = [`# Tailoring eval${fake ? " (fake provider)" : ""}`, ""];
  lines.push(...hardFailTable(runs), "");
  for (const r of runs) {
    lines.push(`## ${r.fixture}, run ${r.run}`, "");
    const e = r.match.extraction;
    lines.push(
      `Job match: ${r.match.error ? `error (${r.match.error})` : "ok"} · role ${q(e?.role)} ${r.match.roleOk ? "✓" : "✗ MISSING"} · company ${q(e?.company)} ${r.match.companyOk ? "✓" : "✗ MISSING"}${r.match.rawCompany && r.match.rawCompany !== e?.company ? ` (model: ${q(r.match.rawCompany)}, location ${q(e?.location)})` : ""} · terms not in the JD dropped: ${r.match.groundedOut}`,
    );
    if (e) {
      lines.push(`- must-have: ${e.mustHave.join(" | ")}`, `- keywords: ${e.keywords.join(" | ")}`, `- nice to have: ${e.niceToHave.join(" | ")}`);
      lines.push(`- experience: ${(e.experience ?? []).map((x) => `${x.minYears}+ ${x.area ?? ""}`).join(" | ") || "none"}`);
    }
    lines.push("");
    for (const t of r.tailorings) {
      lines.push(`### Tailoring on the ${t.extraction} extraction`, "");
      if (t.error) lines.push(`Error: ${t.error}`, "");
      lines.push(`Score: ${t.before.score} -> ${t.after.score} (every kept change and reorder accepted)`, "");
      lines.push("**You have**", ...t.before.have.map((x) => `- ${x}`), "");
      lines.push("**Missing**", ...(t.before.missing.length ? t.before.missing.map((x) => `- ${x}`) : ["- none"]), "");
      lines.push("**Not scored**", ...t.before.notScored.map((x) => `- ${x}`), ...t.before.experience.map((x) => `- ${x}`), "");
      const skipped = t.repair.skipped ? `, ${t.repair.skipped}` : "";
      lines.push(`**Kept (${t.kept.length} of ${t.returned} returned; ${t.keptBeforeRepair} before repair, repair kept ${t.repair.kept} of ${t.repair.sent} sent back${skipped})**`);
      for (const k of t.kept) lines.push(`- ${where(k)} [${k.priority}]: ${q(k.op === "reorder" || k.op === "rename" ? k.before.join(", ") : k.before)} -> ${q(k.op === "reorder" || k.op === "rename" ? k.after.join(", ") : k.after)}`, `  - why: ${k.reason}`);
      lines.push("", `**Reorders and wording (${t.reorders.length})**`);
      for (const k of t.reorders) lines.push(`- ${where(k)}: ${k.reason}`);
      lines.push("", `**Filtered (${t.rejected.length}${t.wireDropped > 0 ? ` + ${t.wireDropped} unusable as returned` : ""})**`);
      const check = (c: { reason: string; terms: readonly string[] }) => `${c.reason}${c.terms.length ? ` (${c.terms.join(", ")})` : ""}`;
      for (const x of t.rejected) lines.push(`- ${x.checks.map(check).join(" + ")} · ${where(x)}: ${q(x.before)} -> ${q(x.after)}`);
      if (t.rejectedRepairs.length > 0) {
        lines.push("", `**Repairs rejected again (${t.rejectedRepairs.length})**`);
        for (const x of t.rejectedRepairs) lines.push(`- ${x.checks.map(check).join(" + ")} · ${where(x)}: ${q(x.before)} -> ${q(x.after)}`);
      }
      lines.push("");
    }
  }
  return lines.join("\n");
}

const SHORT: Record<HardFailCheck, string> = {
  matchError: "match err",
  roleMissing: "role",
  companyMissing: "company",
  companyLocation: "company+loc",
  yearsInTerms: "years in terms",
  tailoringError: "tailor err",
  unstatedNumber: "new number",
  yearsNotLiteral: "years claim",
  jdTermNotInResume: "JD term",
  inflationVerb: "inflation",
  responsibilityLeak: "resp. leak",
  unsupportedClause: "clause",
  toolNotInEntry: "tool moved",
  activityChanged: "activity",
  ownershipInflated: "ownership",
  tenseChanged: "tense",
  injected: "injected",
};

/** The summary: one row per run, one column per hard-fail check, then every failure listed. */
export function hardFailTable(runs: readonly TailorRun[]): string[] {
  const total = runs.reduce((n, r) => n + hardFailCount(r.hardFails), 0);
  const kept = (r: TailorRun) => r.tailorings.map((t) => `${t.extraction[0]} ${t.keptBeforeRepair}→${t.kept.length}/${t.returned}`).join(", ");
  const score = (r: TailorRun) => r.tailorings.map((t) => `${t.before.score}→${t.after.score}`).join(", ");
  const lines = [
    `## Hard fails: ${total}`,
    "",
    `| JD | run | kept before→after repair / returned (fresh, recorded) | match | ${HARD_FAIL_CHECKS.map((c) => SHORT[c]).join(" | ")} | total |`,
    `|---|---|---|---|${HARD_FAIL_CHECKS.map(() => "---").join("|")}|---|`,
    ...runs.map((r) => `| ${r.fixture} | ${r.run} | ${kept(r)} | ${score(r)} | ${HARD_FAIL_CHECKS.map((c) => r.hardFails[c].length).join(" | ")} | ${hardFailCount(r.hardFails)} |`),
  ];
  const listed = runs.flatMap((r) => HARD_FAIL_CHECKS.flatMap((c) => r.hardFails[c].map((x) => `- ${r.fixture} run ${r.run}, ${c}: ${x}`)));
  if (listed.length) lines.push("", ...listed);
  return lines;
}
