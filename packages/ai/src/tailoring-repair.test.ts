import { emptyInvalidTargetCounts, repairReason, repairRequests, ResumeSchema, sampleResume, type AnalysisSuggestion, type JobExtraction } from "@jobtechuko/shared";
import { describe, expect, it } from "vitest";
import { parseAiConfig } from "./config";
import { AiError } from "./errors";
import { runMeteredTask } from "./metered";
import { resumeTailoringTask } from "./prompts/resume-tailoring";
import { InMemoryLedger } from "./testing";
import { resumeTailoringRepairTask, tailorWithRepair, type RepairCall } from "./prompts/resume-tailoring-repair";
import type { TailoringTaskOutput } from "./prompts/resume-tailoring";

// The backend fresher of the tailoring eval (sample resume plus a plain internship).
const ORDERS = "Worked on the order service of a food delivery app that handles about 300 orders a day.";
const UPI = "Built 6 REST endpoints in Node.js/Express for a UPI reconciliation dashboard.";
const resume = ResumeSchema.parse({
  ...sampleResume,
  experience: [
    ...sampleResume.experience,
    { id: "exp-2", type: "internship", role: "Software Engineering Intern", organization: "Example Foods Pvt. Ltd.", bullets: [ORDERS] },
  ],
});
const extraction: JobExtraction = {
  isJobDescription: true,
  role: "Backend Developer",
  company: "Example Tech",
  seniority: "fresher",
  mustHave: ["Node.js", "REST APIs", "PostgreSQL"],
  niceToHave: [],
  responsibilities: [],
  keywords: [],
};

const bullet = (itemId: string, index: number, before: string, after: string): AnalysisSuggestion => ({
  op: "replace",
  target: { section: "experience", itemId, field: "bullets", index },
  before,
  after,
  reason: "Uses the job's wording.",
  priority: "medium",
});
const answer = (suggestions: AnalysisSuggestion[]): TailoringTaskOutput => ({ suggestions, discarded: emptyInvalidTargetCounts(), addedItems: 0, overLimit: 0 });

const INFLATED = bullet("exp-2", 0, ORDERS, "Developed the order service for a food-delivery app processing roughly 300 daily orders.");
const MOVED_TOOL = bullet("exp-1", 0, UPI, "Built 6 REST endpoints using Node.js, Express and TypeScript for a UPI reconciliation dashboard.");
const SAME = bullet("exp-1", 0, UPI, UPI);

describe("tailoring repair round", () => {
  it("sends only fixable rejections back, with their exact reasons", () => {
    const first = tailorWithRepair(resume, extraction, answer([INFLATED, MOVED_TOOL, SAME]), async () => answer([]), { collectRejected: true });
    return first.then(({ first: filtered }) => {
      const requests = repairRequests(filtered.rejected);
      // The no-change rewrite (badRewrite) is never sent back.
      expect(requests.map((r) => r.target.itemId)).toEqual(["exp-2", "exp-1"]);
      expect(requests[0]!.reasons).toEqual([
        'made the claim stronger: keep a modest verb like the original\'s "worked on"',
        "changed the activity: say what the original says, in better words",
      ]);
      expect(requests[1]!.reasons).toEqual(["added: TypeScript, which this entry never mentions (only tools this entry already names)"]);
    });
  });

  it("keeps a repaired proposal that passes every filter; ignores other targets and still-bad repairs", async () => {
    const calls: unknown[] = [];
    const call: RepairCall = async (task, input) => {
      calls.push(input.requests.length);
      expect(task).toBe(resumeTailoringRepairTask);
      return answer([
        bullet("exp-2", 0, ORDERS, "Worked on the order service for a food delivery app handling about 300 orders a day."),
        bullet("exp-1", 0, UPI, "Built 6 REST endpoints using Node.js, Express and TypeScript for the UPI dashboard."), // still moves TypeScript
        bullet("exp-1", 1, "Cut a slow report query from 4s to 300ms by adding PostgreSQL indexes.", "Cut a slow PostgreSQL report query from 4s to 300ms by adding indexes."), // never sent back
      ]);
    };
    const result = await tailorWithRepair(resume, extraction, answer([INFLATED, MOVED_TOOL]), call, { collectRejected: true });
    expect(calls).toEqual([2]);
    expect(result.first.suggestions).toHaveLength(0);
    expect(result.final.suggestions.map((s) => s.target.itemId)).toEqual(["exp-2"]);
    expect(result.repair).toEqual({ sent: 2, kept: 1 });
    expect(result.rejectedRepairs.map((r) => r.reason)).toEqual(["toolNotInEntry"]);
    expect(result.final.droppedSuggestions).toBe(1);
  });

  it("a failed or cancelled repair keeps the first result", async () => {
    const fails: RepairCall = async () => {
      throw new AiError("cancelled", "cancelled");
    };
    const result = await tailorWithRepair(resume, extraction, answer([INFLATED]), fails);
    expect(result.final).toBe(result.first);
    expect(result.repair).toEqual({ sent: 1, kept: 0, skipped: "cancelled" });
  });

  it("nothing to repair: no call", async () => {
    let called = false;
    const result = await tailorWithRepair(resume, extraction, answer([SAME]), async () => {
      called = true;
      return answer([]);
    });
    expect(called).toBe(false);
    expect(result.repair.skipped).toBe("none");
  });

  it("reason wording for each fixable check", () => {
    expect(repairReason({ reason: "neverDrop", terms: ["TypeScript", "Next.js"] })).toBe("dropped: TypeScript, Next.js (keep every one of them)");
    expect(repairReason({ reason: "jdSkillNotInResume", terms: ["Docker"] })).toBe("added: Docker not in your resume");
    expect(repairReason({ reason: "activityChanged", terms: ["-assembl"] })).toBe("changed the activity: say what the original says, in better words");
  });
});

describe("the repair call runs inside the tailoring's own reservation", () => {
  const fakeConfig = parseAiConfig({ AI_ENABLED: "true", AI_PROVIDER: "fake", AI_GLOBAL_DAILY_CAP: "100" });

  it("one reserve, one complete, the follow-up's tokens added; a second follow-up is refused", async () => {
    const ledger = new InMemoryLedger();
    let second: unknown;
    const result = await runMeteredTask({
      config: fakeConfig,
      ledger,
      userId: "u",
      task: resumeTailoringTask,
      input: { resume, extraction },
      postProcess: async (data, { followUp }) => {
        const repaired = await tailorWithRepair(resume, extraction, { ...data, suggestions: [INFLATED] }, followUp);
        second = await followUp(resumeTailoringRepairTask, { resume, extraction, requests: [] }).catch((e: unknown) => e);
        return { data: repaired, droppedSuggestions: repaired.final.droppedSuggestions };
      },
    });
    expect(ledger.count("reserve")).toBe(1);
    expect(ledger.count("complete")).toBe(1);
    expect(ledger.count("refund")).toBe(0);
    expect(result.data.repair).toEqual({ sent: 1, kept: 0 }); // the fake provider never repairs
    expect(second).toBeInstanceOf(AiError);
  });
});
