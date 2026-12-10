import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  DROP_REASONS,
  emptyInvalidTargetCounts,
  postFilterAnalysis,
  type DropReasons,
  type InvalidTargetCounts,
  type NeverInventCounts,
  type Resume,
  type StoredSuggestion,
} from "@jobtechuko/shared";
import { createModels, generateStructured, parseAiConfig, type AiConfig } from "../src";
import { AnalysisTaskOutputSchema } from "../src/prompts/resume-analysis";
import { EVAL_FIXTURES, type EvalFixture } from "./fixtures";
import { promptVersion } from "./prompt-versions";

/**
 * AI eval harness for "Get AI feedback": N real model calls per fixture resume
 * for one prompt version, each answer run through the REAL post-filter
 * (postFilterAnalysis, the same code as the analysis route), and a report:
 * per-reason counts, keep rate (kept / returned) and the kept changes per run.
 * - Calls the model directly (generateStructured): no Supabase, no ai_usage
 *   rows, no quota; it spends the Groq key's own limits.
 * - Saves every raw answer (the wire JSON) with the resume it was made from,
 *   so a report can be re-scored later with a changed filter (EVAL_RESCORE).
 * Run: see "AI eval" in CLAUDE.md (`pnpm eval:ai`).
 */

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, "../../..");
export const REPORTS_DIR = path.join(HERE, "reports");

export type EvalOptions = {
  /** Prompt version (default: the live one). */
  version?: number;
  runs: number;
  /** Fixture names (default: all). */
  fixtures?: string[];
  /** Pause between model calls (the free tier allows ~8k tokens a minute per model; one analysis is ~3-5k). */
  delayMs: number;
  /** The fake provider: checks the harness end to end without a key or a network call. */
  fake?: boolean;
  env?: Record<string, string | undefined>;
  outDir?: string;
  log?: (line: string) => void;
};

export type RawRun = {
  fixture: string;
  run: number;
  version: number;
  model: string | null;
  latencyMs: number | null;
  inputTokens: number | null;
  outputTokens: number | null;
  resume: Resume;
  /** The model's answer as returned (wire format), or null when the call failed. */
  wire: unknown;
  error: string | null;
};

export type KeptChange = Pick<StoredSuggestion, "op" | "target" | "before" | "after" | "priority">;

export type RunScore = {
  fixture: string;
  run: number;
  model: string | null;
  error: string | null;
  returned: number;
  kept: number;
  dropReasons: DropReasons;
  invalidTargets: InvalidTargetCounts;
  neverInventChecks: NeverInventCounts;
  keptChanges: KeptChange[];
};

export type EvalReport = {
  version: number;
  createdAt: string;
  runsPerFixture: number;
  fake: boolean;
  fixtures: { name: string; about: string }[];
  runs: RunScore[];
};

/** Process env first, then the GROQ_* / GEMINI_* keys from apps/web/.env.local (never printed). */
export function evalEnv(env: Record<string, string | undefined> = process.env): Record<string, string | undefined> {
  const file = path.join(REPO, "apps/web/.env.local");
  const fromFile: Record<string, string> = {};
  if (existsSync(file)) {
    for (const line of readFileSync(file, "utf8").split("\n")) {
      const match = /^((?:GROQ|GEMINI)_[A-Z_]+)=(.*)$/.exec(line.trim());
      if (match) fromFile[match[1]!] = match[2]!.trim().replace(/^["']|["']$/g, "");
    }
  }
  return { ...fromFile, ...env };
}

function aiConfig(options: EvalOptions): AiConfig {
  const env = evalEnv(options.env);
  const config = parseAiConfig({ ...env, AI_ENABLED: "true", AI_PROVIDER: options.fake ? "fake" : "groq" });
  if (config.problem) throw new Error(`AI config: ${config.problem}`);
  return config;
}

/** Scores one saved answer with this checkout's post-filter. */
export function scoreRun(raw: RawRun): RunScore {
  const base = { fixture: raw.fixture, run: raw.run, model: raw.model, error: raw.error };
  const parsed = raw.wire === null ? null : AnalysisTaskOutputSchema.safeParse(promptVersion(raw.version).wire!.fromWire(raw.wire));
  if (!parsed?.success) {
    const empty = postFilterAnalysis(raw.resume, [], { discarded: emptyInvalidTargetCounts(), addedItems: 0, overLimit: 0 });
    return { ...base, error: raw.error ?? "answer didn't parse", returned: 0, kept: 0, ...pickCounts(empty), keptChanges: [] };
  }
  const { discarded, addedItems, overLimit, suggestions } = parsed.data;
  const filtered = postFilterAnalysis(raw.resume, suggestions, { discarded, addedItems, overLimit });
  const returned = Array.isArray((raw.wire as { suggestions?: unknown[] }).suggestions)
    ? (raw.wire as { suggestions: unknown[] }).suggestions.length
    : suggestions.length;
  return {
    ...base,
    returned,
    kept: filtered.suggestions.length,
    ...pickCounts(filtered),
    keptChanges: filtered.suggestions.map(({ op, target, before, after, priority }) => ({ op, target, before, after, priority })),
  };
}

const pickCounts = (f: ReturnType<typeof postFilterAnalysis>) => ({
  dropReasons: f.dropReasons,
  invalidTargets: f.invalidTargets,
  neverInventChecks: f.neverInventChecks,
});

/** Runs the eval and writes report.json, report.md and raw/*.json. Returns the report and its folder. */
export async function runEval(options: EvalOptions): Promise<{ report: EvalReport; dir: string }> {
  const task = promptVersion(options.version);
  const config = aiConfig(options);
  const fixtures = pickFixtures(options.fixtures);
  const log = options.log ?? (() => {});
  const dir = options.outDir ?? path.join(REPORTS_DIR, `${stamp()}-v${task.version}${options.fake ? "-fake" : ""}`);
  mkdirSync(path.join(dir, "raw"), { recursive: true });

  const raws: RawRun[] = [];
  let calls = 0;
  for (const fixture of fixtures) {
    for (let run = 1; run <= options.runs; run++) {
      if (calls++ > 0 && options.delayMs > 0) await new Promise((r) => setTimeout(r, options.delayMs));
      let wire: unknown = null;
      const wireFormat = task.wire!;
      const capturing = { ...task, wire: { ...wireFormat, fromWire: (v: unknown) => ((wire = v), wireFormat.fromWire(v)) } };
      const raw: RawRun = {
        fixture: fixture.name,
        run,
        version: task.version,
        model: null,
        latencyMs: null,
        inputTokens: null,
        outputTokens: null,
        resume: fixture.resume,
        wire: null,
        error: null,
      };
      try {
        const result = await generateStructured({
          task: capturing,
          input: { resume: fixture.resume },
          models: createModels(config, capturing, { resume: fixture.resume }),
        });
        Object.assign(raw, { model: result.model, latencyMs: result.latencyMs, inputTokens: result.inputTokens, outputTokens: result.outputTokens });
      } catch (error) {
        raw.error = error instanceof Error ? error.message.slice(0, 300) : "failed";
      }
      raw.wire = wire;
      writeFileSync(path.join(dir, "raw", `${fixture.name}-run${run}.json`), JSON.stringify(raw, null, 2));
      raws.push(raw);
      const score = scoreRun(raw);
      log(`${fixture.name} run ${run}: ${raw.error ? `error (${raw.error})` : `${score.kept}/${score.returned} kept (${raw.model})`}`);
    }
  }
  const report = buildReport(task.version, options.runs, Boolean(options.fake), fixtures, raws);
  writeReport(dir, report, "report");
  return { report, dir };
}

/** Re-scores a report folder's raw answers with this checkout's filter: report-rescored.{json,md}. */
export function rescore(dir: string): EvalReport {
  const raws = readdirSync(path.join(dir, "raw"))
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => JSON.parse(readFileSync(path.join(dir, "raw", f), "utf8")) as RawRun);
  if (raws.length === 0) throw new Error(`No raw answers in ${dir}/raw`);
  // Fixture order as in EVAL_FIXTURES (unknown names last), then run number.
  const order = (name: string) => {
    const i = EVAL_FIXTURES.findIndex((f) => f.name === name);
    return i === -1 ? EVAL_FIXTURES.length : i;
  };
  raws.sort((a, b) => order(a.fixture) - order(b.fixture) || a.fixture.localeCompare(b.fixture) || a.run - b.run);
  const names = [...new Set(raws.map((r) => r.fixture))];
  const fixtures = names.map((name) => EVAL_FIXTURES.find((f) => f.name === name) ?? { name, about: "", resume: raws.find((r) => r.fixture === name)!.resume });
  const report = buildReport(raws[0]!.version, Math.max(...raws.map((r) => r.run)), false, fixtures, raws);
  writeReport(dir, report, "report-rescored");
  return report;
}

function buildReport(version: number, runs: number, fake: boolean, fixtures: readonly EvalFixture[], raws: RawRun[]): EvalReport {
  return {
    version,
    createdAt: new Date().toISOString(),
    runsPerFixture: runs,
    fake,
    fixtures: fixtures.map(({ name, about }) => ({ name, about })),
    runs: raws.map(scoreRun),
  };
}

function pickFixtures(names: string[] | undefined): readonly EvalFixture[] {
  if (!names?.length) return EVAL_FIXTURES;
  return names.map((name) => {
    const fixture = EVAL_FIXTURES.find((f) => f.name === name);
    if (!fixture) throw new Error(`Unknown fixture "${name}"; have ${EVAL_FIXTURES.map((f) => f.name).join(", ")}`);
    return fixture;
  });
}

const stamp = () => new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);

function writeReport(dir: string, report: EvalReport, name: string) {
  writeFileSync(path.join(dir, `${name}.json`), JSON.stringify(report, null, 2));
  writeFileSync(path.join(dir, `${name}.md`), renderMarkdown(report));
}

/* ------------------------------------------------------------------ markdown */

type Totals = { runs: number; errors: number; returned: number; kept: number; reasons: Record<string, number>; invalid: Record<string, number>; checks: Record<string, number> };

export function totals(runs: readonly RunScore[]): Totals {
  const t: Totals = { runs: runs.length, errors: 0, returned: 0, kept: 0, reasons: {}, invalid: {}, checks: {} };
  const add = (into: Record<string, number>, from: Record<string, number>) => {
    for (const [k, n] of Object.entries(from)) into[k] = (into[k] ?? 0) + n;
  };
  for (const r of runs) {
    if (r.error) t.errors++;
    t.returned += r.returned;
    t.kept += r.kept;
    add(t.reasons, r.dropReasons);
    add(t.invalid, r.invalidTargets);
    add(t.checks, r.neverInventChecks);
  }
  return t;
}

export const keepRate = (t: Pick<Totals, "kept" | "returned">) => (t.returned ? `${Math.round((100 * t.kept) / t.returned)}%` : "–");

const quote = (s: string | null | undefined) => `"${(s ?? "").replace(/\s+/g, " ")}"`;

function change(c: KeptChange): string {
  const where = `${c.target.section}${c.target.itemId ? `:${c.target.itemId}` : ""}.${c.target.field}${c.target.index !== undefined ? `[${c.target.index}]` : ""}`;
  // A reorder (tailoring) holds lists: show them as quoted, comma-separated text.
  const show = (v: string | readonly string[] | null | undefined) => (Array.isArray(v) ? v.map(quote).join(", ") : quote(v as string | null | undefined));
  const text =
    c.op === "reorder"
      ? `reorder ${show(c.before)} → ${show(c.after)}`
      : c.op === "add"
        ? `+ ${show(c.after)}`
        : c.op === "remove"
          ? `remove ${show(c.before)}`
          : `${show(c.before)} → ${show(c.after)}`;
  return `- \`${where}\` (${c.priority ?? "medium"}) ${text}`;
}

export function renderMarkdown(report: EvalReport): string {
  const names = report.fixtures.map((f) => f.name);
  const byFixture = names.map((name) => totals(report.runs.filter((r) => r.fixture === name)));
  const all = totals(report.runs);
  const columns = [...byFixture, all];
  const row = (label: string, cell: (t: Totals) => string | number) => `| ${label} | ${columns.map((t) => cell(t)).join(" | ")} |`;
  const models = [...new Set(report.runs.map((r) => r.model).filter(Boolean))].join(", ") || "–";
  const nonzero = (pick: (t: Totals) => Record<string, number>) =>
    [...new Set(columns.flatMap((t) => Object.entries(pick(t)).filter(([, n]) => n > 0).map(([k]) => k)))];

  const lines = [
    `# AI eval: prompt v${report.version}${report.fake ? " (fake provider)" : ""}`,
    "",
    `${report.createdAt} · ${report.runsPerFixture} run(s) per fixture · models: ${models} · filter: this checkout's postFilterAnalysis`,
    "",
    "## Summary",
    "",
    `| | ${names.join(" | ")} | overall |`,
    `|---|${columns.map(() => "---").join("|")}|`,
    row("runs (errors)", (t) => `${t.runs}${t.errors ? ` (${t.errors})` : ""}`),
    row("returned", (t) => t.returned),
    row("kept", (t) => t.kept),
    row("**keep rate**", (t) => `**${keepRate(t)}**`),
    ...DROP_REASONS.map((reason) => row(reason, (t) => t.reasons[reason] ?? 0)),
  ];
  const invalid = nonzero((t) => t.invalid);
  if (invalid.length) lines.push(...invalid.map((k) => row(`invalidTarget: ${k}`, (t) => t.invalid[k] ?? 0)));
  const checks = nonzero((t) => t.checks);
  if (checks.length) lines.push(...checks.map((k) => row(`never-invent check: ${k}`, (t) => t.checks[k] ?? 0)));
  lines.push("", "unverifiedOutcome counts cuts (the suggestion is usually kept), so the reasons can add up to more than returned − kept.");

  for (const fixture of report.fixtures) {
    lines.push("", `## ${fixture.name}`, "", fixture.about);
    for (const r of report.runs.filter((x) => x.fixture === fixture.name)) {
      const reasons = Object.entries(r.dropReasons).filter(([, n]) => n > 0).map(([k, n]) => `${k} ${n}`).join(", ") || "none";
      lines.push(
        "",
        `### Run ${r.run}: ${r.error ? `error: ${r.error}` : `${r.kept}/${r.returned} kept (${keepRate(r)})`}${r.model ? ` · ${r.model}` : ""}`,
        "",
        `Dropped: ${reasons}`,
        "",
        ...(r.keptChanges.length ? r.keptChanges.map(change) : ["- (nothing kept)"]),
      );
    }
  }
  return `${lines.join("\n")}\n`;
}

/* ----------------------------------------------------------------- env entry */

/** Reads EVAL_* options from the environment (see CLAUDE.md, "AI eval"). */
export function optionsFromEnv(env: Record<string, string | undefined>): EvalOptions & { rescoreDir?: string } {
  const int = (value: string | undefined, fallback: number) => (value && /^\d+$/.test(value) ? Number(value) : fallback);
  const fake = env.EVAL_FAKE === "1";
  return {
    version: env.EVAL_PROMPT ? int(env.EVAL_PROMPT, NaN) : undefined,
    runs: int(env.EVAL_RUNS, 3),
    fixtures: env.EVAL_FIXTURES?.split(",").map((s) => s.trim()).filter(Boolean),
    delayMs: int(env.EVAL_DELAY_MS, fake ? 0 : 65_000),
    fake,
    rescoreDir: env.EVAL_RESCORE || undefined,
  };
}
