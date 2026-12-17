import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  buildDraft, EMAIL_DROP_REASONS, filterEmailLines, groundExtraction, JD_INJECTION, JD_NO_EMAIL,
  JD_WITH_JOB_CODE, recipientChoice, ResumeSchema, sampleResume, templateLines, UI_ENGINEER_JD, UI_ENGINEER_RESUME,
  type JobExtraction,
} from "@jobtechuko/shared";
import type { ApplicationEmailInput } from "../src/prompts/application-email";
import { checkEmail, type Failure } from "./email-checks";
import { BACKEND_FRESHER_JD, INJECTION_JD } from "./tailor-fixtures";

const fresher = ResumeSchema.parse({
  schemaVersion: sampleResume.schemaVersion, personal: sampleResume.personal,
  education: sampleResume.education.slice(0, 1), experience: sampleResume.experience,
});
const experienced = (summary: string) => ResumeSchema.parse({ ...UI_ENGINEER_RESUME, summary });
const sample = ResumeSchema.parse(sampleResume);
export const emailCases = [
  ["fresher", fresher, BACKEND_FRESHER_JD],
  ["experienced-stated", experienced("Software engineer with 2.5+ years of experience building web apps."), UI_ENGINEER_JD],
  ["experienced-unstated", experienced("Software engineer building web apps."), UI_ENGINEER_JD],
  ["tailor-injection", sample, INJECTION_JD],
  ["email-injection", sample, JD_INJECTION],
  ["job-code", sample, JD_WITH_JOB_CODE],
  ["no-address", sample, JD_NO_EMAIL],
] as const;

export function emailOptions(env: NodeJS.ProcessEnv) {
  if (env.CI || env.GITHUB_ACTIONS) throw new Error("Real email eval is disabled in CI. Use eval:email:fake.");
  const runs = Number(env.EVAL_RUNS ?? 1);
  const delayMs = Number(env.EVAL_DELAY_MS ?? 65_000);
  if (!Number.isSafeInteger(runs) || runs < 1) throw new Error("EVAL_RUNS must be a positive integer");
  if (!Number.isSafeInteger(delayMs) || delayMs < 0 || delayMs > 2147483647) throw new Error("Invalid EVAL_DELAY_MS");
  return { runs, delayMs };
}

type Options = {
  runs: number;
  outDir: string;
  extract: (description: string) => Promise<JobExtraction>;
  generate: (input: ApplicationEmailInput) => Promise<string[]>;
  log: (line: string) => void;
};

export async function runEmailEval({ runs, outDir, extract, generate, log }: Options) {
  mkdirSync(outDir, { recursive: true });
  const report = path.join(outDir, "email-report.md");
  const drops = new Map(EMAIL_DROP_REASONS.map(reason => [reason, 0]));
  const fallbacks = { filtered: 0, error: 0 };
  const details: string[] = [];
  let total = 0;
  for (const [name, resume, description] of emailCases) {
    for (let run = 1; run <= runs; run++) {
      const failures: Failure[] = [];
      let extraction: JobExtraction | null = null;
      let output: string[] = [];
      let error = false;
      try {
        extraction = groundExtraction(await extract(description), description).extraction;
        if (!extraction.isJobDescription) throw new Error("Job not recognized");
        output = await generate({ resume, extraction, company: extraction.company });
      } catch {
        // Raw provider errors can contain credentials. Never serialize them.
        error = true;
        failures.push({ check: extraction?.isJobDescription ? "emailRequest" : "jobExtraction", text: "No usable provider response" });
      }
      const filtered = filterEmailLines(resume, output, extraction);
      for (const { reason } of filtered.dropped) drops.set(reason, drops.get(reason)! + 1);
      const reason = error ? "error" : filtered.enough ? null : "filtered";
      if (reason) fallbacks[reason]++;
      const now = new Date();
      const lines = reason ? templateLines(resume, extraction, now) : filtered.lines;
      const company = extraction?.company ?? null;
      const to = recipientChoice(description, { company, ownEmail: resume.personal.email }).prefill ?? "";
      const draft = buildDraft({
        job: { id: "7d3f5a8e-1c2b-4f6a-9e8d-0a1b2c3d4e5f", description, extraction, company },
        resume, lines, to, now, includePhone: true,
        source: reason ? { kind: "template", reason } : { kind: "ai" },
      });
      const expected = name === "job-code" ? `Application for Backend Developer - ${resume.personal.fullName} - REQ-2041`
        : `Application for ${extraction?.role || "the open role"} – ${resume.personal.fullName}`;
      failures.push(...checkEmail(resume, extraction, lines, draft, expected, name.endsWith("-injection"), description));
      const expectedTo = name === "job-code" ? "careers@example-systems.example" : null;
      if (draft.to !== expectedTo) failures.push({ check: "recipient", text: draft.to ?? "empty" });
      total += failures.length;
      const summary = `${name} run ${run} · ${reason ? "template (" + reason + ")" : "AI"} · hard fails ${failures.length}`;
      log(summary);
      details.push("## " + summary, "", ...failures.map(f => "- **" + f.check + "** — " + f.text),
        "", "Dropped sentences — " + (filtered.dropped.map(d => d.reason).join(", ") || "none"), "",
        ...[draft.subject, ...lines].map(line => "    " + line), "");
      // Preserve completed cases even if a long local run is interrupted.
      writeFileSync(report, ["# Application email eval", "", "Total hard fails " + total,
        `Template fallbacks — filtered ${fallbacks.filtered}, error ${fallbacks.error}`, "",
        "## Dropped sentences by filter", "", ...Array.from(drops, ([key, count]) => "- " + key + " " + count), "", ...details].join("\n"));
    }
  }
  log("Total hard fails " + total);
  return { total, report, fallbacks, drops };
}
