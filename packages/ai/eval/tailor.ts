import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  buildTailored,
  experienceLine,
  groundExtraction,
  JobExtractionSchema,
  matchJob,
  postFilterTailoring,
  ResumeSchema,
  tailoringReorders,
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
import { createModels, generateStructured, parseAiConfig, type AiConfig, type AiTask } from "../src";
import { jobMatchTask } from "../src/prompts/job-match";
import { resumeTailoringTask, TailoringTaskOutputSchema } from "../src/prompts/resume-tailoring";
import { REPORTS_DIR, evalEnv } from "./run";

/**
 * Tailoring eval (`pnpm eval:tailor`): per fixture and run, a real job-match
 * call on the fixture's JD (does it return role and company, atomic terms,
 * experience apart?) and a real tailoring call, each answer through this
 * checkout's code (groundExtraction, matchJob, postFilterTailoring with the
 * rejected list, tailoringReorders). Tailoring runs twice per run: on the
 * fresh extraction and on the fixture's recorded one (what the app had when
 * the case was found). Report: You have / Missing / Not scored / Experience,
 * score before and after (every kept change accepted), the kept proposals and
 * every filtered one with its check and terms. Synthetic fixtures only; no
 * Supabase, no quota; spends the Groq key's limits (~2-3k tokens a call).
 */

export type TailorFixture = { name: string; about: string; jd: string; extraction: JobExtraction; resume: Resume; now: Date };

export const TAILOR_FIXTURES: readonly TailorFixture[] = [
  {
    name: "ui-engineer",
    about: "UI Engineer (React/Redux, TS, Jest/RTL, REST, a11y); frontend engineer with ~3 years",
    jd: UI_ENGINEER_JD,
    extraction: UI_ENGINEER_EXTRACTION,
    resume: ResumeSchema.parse(UI_ENGINEER_RESUME),
    now: UI_ENGINEER_NOW,
  },
];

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
  reorders: StoredSuggestion[];
  rejected: RejectedProposal[];
  wireDropped: number;
  before: MatchSummary;
  after: MatchSummary;
};

export type TailorRun = {
  fixture: string;
  run: number;
  match: { error: string | null; extraction: JobExtraction | null; groundedOut: number; roleOk: boolean; companyOk: boolean };
  tailorings: TailoringScore[];
};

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

export function scoreTailoring(fixture: TailorFixture, extraction: JobExtraction, which: "fresh" | "recorded", output: unknown, error: string | null): TailoringScore {
  const before = matchJob(fixture.resume, extraction, fixture.now);
  const parsed = TailoringTaskOutputSchema.safeParse(output);
  const reorders = tailoringReorders(fixture.resume, extraction);
  if (!parsed.success) {
    const s = summary(before);
    return { extraction: which, error: error ?? "answer didn't parse", returned: 0, kept: [], reorders, rejected: [], wireDropped: 0, before: s, after: s };
  }
  const { suggestions, ...wire } = parsed.data;
  const filtered = postFilterTailoring(fixture.resume, suggestions, wire, extraction, { collectRejected: true });
  const all = [...filtered.suggestions, ...reorders];
  const built = buildTailored(fixture.resume, all, all.map((s) => ({ id: s.id })));
  return {
    extraction: which,
    error,
    returned: suggestions.length + wire.addedItems + wire.overLimit + Object.values(wire.discarded).reduce((a, b) => a + b, 0),
    kept: filtered.suggestions,
    reorders,
    rejected: filtered.rejected,
    wireDropped: filtered.droppedSuggestions - filtered.rejected.length,
    before: summary(before),
    after: summary(matchJob(built.resume, extraction, fixture.now)),
  };
}

export async function runTailorEval(options: TailorEvalOptions): Promise<{ runs: TailorRun[]; dir: string }> {
  const cfg = config(options);
  const log = options.log ?? (() => {});
  const dir = options.outDir ?? path.join(REPORTS_DIR, `${new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19)}-tailor${options.fake ? "-fake" : ""}`);
  mkdirSync(dir, { recursive: true });
  const runs: TailorRun[] = [];
  let calls = 0;
  const pause = async () => {
    if (calls++ > 0 && options.delayMs > 0) await new Promise((r) => setTimeout(r, options.delayMs));
  };
  for (const fixture of TAILOR_FIXTURES) {
    for (let run = 1; run <= options.runs; run++) {
      await pause();
      const m = await call(jobMatchTask, { description: fixture.jd }, cfg);
      const parsedMatch = m.data ? JobExtractionSchema.safeParse(m.data) : null;
      const grounded = parsedMatch?.success ? groundExtraction(parsedMatch.data, fixture.jd) : null;
      const fresh = grounded?.extraction ?? null;
      const result: TailorRun = {
        fixture: fixture.name,
        run,
        match: {
          error: m.error ?? (parsedMatch && !parsedMatch.success ? "extraction didn't parse" : null),
          extraction: fresh,
          groundedOut: grounded?.dropped ?? 0,
          roleOk: Boolean(fresh?.role?.trim()),
          companyOk: Boolean(fresh?.company?.trim()),
        },
        tailorings: [],
      };
      for (const [which, extraction] of [["fresh", fresh], ["recorded", fixture.extraction]] as const) {
        if (!extraction) continue;
        await pause();
        const t = await call(resumeTailoringTask, { resume: fixture.resume, extraction }, cfg);
        result.tailorings.push(scoreTailoring(fixture, extraction, which, t.data, t.error));
      }
      runs.push(result);
      log(
        `${fixture.name} run ${run}: role ${result.match.roleOk ? "ok" : "MISSING"}, company ${result.match.companyOk ? "ok" : "MISSING"}; ` +
          result.tailorings.map((t) => `${t.extraction}: ${t.kept.length}/${t.returned} kept, ${t.before.score} -> ${t.after.score}`).join("; "),
      );
    }
  }
  writeFileSync(path.join(dir, "tailor-report.json"), JSON.stringify(runs, null, 2));
  writeFileSync(path.join(dir, "tailor-report.md"), renderTailorReport(runs, Boolean(options.fake)));
  return { runs, dir };
}

const q = (s: string | null | undefined) => `"${(s ?? "").replace(/\s+/g, " ")}"`;
const where = (s: { target: { section: string; itemId?: string; field: string; index?: number } }) =>
  `${s.target.section}${s.target.itemId ? `:${s.target.itemId}` : ""}.${s.target.field}${s.target.index !== undefined ? `[${s.target.index}]` : ""}`;

export function renderTailorReport(runs: readonly TailorRun[], fake: boolean): string {
  const lines = [`# Tailoring eval${fake ? " (fake provider)" : ""}`, ""];
  for (const r of runs) {
    lines.push(`## ${r.fixture}, run ${r.run}`, "");
    const e = r.match.extraction;
    lines.push(
      `Job match: ${r.match.error ? `error (${r.match.error})` : "ok"} · role ${q(e?.role)} ${r.match.roleOk ? "✓" : "✗ MISSING"} · company ${q(e?.company)} ${r.match.companyOk ? "✓" : "✗ MISSING"} · terms not in the JD dropped: ${r.match.groundedOut}`,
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
      lines.push(`**Kept (${t.kept.length} of ${t.returned} returned)**`);
      for (const k of t.kept) lines.push(`- ${where(k)} [${k.priority}]: ${q(k.op === "reorder" ? "" : k.before)} -> ${q(k.op === "reorder" ? "" : k.after)}`, `  - why: ${k.reason}`);
      lines.push("", `**Reorders (${t.reorders.length})**`);
      for (const k of t.reorders) lines.push(`- ${where(k)}: ${k.reason}`);
      lines.push("", `**Filtered (${t.rejected.length}${t.wireDropped > 0 ? ` + ${t.wireDropped} unusable as returned` : ""})**`);
      for (const x of t.rejected) lines.push(`- ${x.reason}${x.terms.length ? ` (${x.terms.join(", ")})` : ""} · ${where(x)}: ${q(x.before)} -> ${q(x.after)}`);
      lines.push("");
    }
  }
  return lines.join("\n");
}
