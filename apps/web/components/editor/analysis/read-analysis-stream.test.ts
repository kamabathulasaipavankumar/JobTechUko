import { sampleResume, ResumeSchema, StoredAnalysisSchema, hashResumeContent } from "@jobtechuko/shared";
import { describe, expect, it } from "vitest";
import { readAnalysisStream } from "./read-analysis-stream";

const analysis = StoredAnalysisSchema.parse({
  version: 1,
  summary: "Good start.",
  strengths: [],
  gaps: [],
  sections: [],
  suggestions: [],
  dropped: 0,
  hash: hashResumeContent(ResumeSchema.parse(sampleResume)),
  model: "fake",
  createdAt: new Date(0).toISOString(),
});
const LINES = [
  { type: "progress", step: "started" },
  { type: "progress", step: "answered" },
  { type: "progress", step: "checked" },
  { type: "progress", step: "stored" },
  { type: "done", analysis },
].map((e) => `${JSON.stringify(e)}\n`);

/** A body that delivers these chunks (optionally waiting first). */
function body(chunks: string[], delayMs = 0) {
  const enc = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    async start(controller) {
      if (delayMs) await new Promise((r) => setTimeout(r, delayMs));
      for (const c of chunks) controller.enqueue(enc.encode(c));
      controller.close();
    },
  });
}

describe("readAnalysisStream", () => {
  it("event by event: every step, then the result", async () => {
    const steps: string[] = [];
    const final = await readAnalysisStream(body(LINES), (e) => steps.push(e.step));
    expect(steps).toEqual(["started", "answered", "checked", "stored"]);
    expect(final).toMatchObject({ type: "done", analysis: { summary: "Good start." } });
  });

  it("buffered: everything arrives in one chunk at the end, and it still completes normally", async () => {
    const steps: string[] = [];
    const final = await readAnalysisStream(body([LINES.join("")], 50), (e) => steps.push(e.step));
    expect(steps).toEqual(["started", "answered", "checked", "stored"]);
    expect(final?.type).toBe("done");
  });

  it("cut mid-line and without a final newline", async () => {
    const all = LINES.join("").trimEnd();
    const cuts = [all.slice(0, 17), all.slice(17, 90), all.slice(90)];
    const final = await readAnalysisStream(body(cuts), () => {});
    expect(final?.type).toBe("done");
  });

  it("an error event is returned; a stream that just ends returns null", async () => {
    const err = `${JSON.stringify({ type: "error", error: "Busy.", code: "ai:rate_limited" })}\n`;
    expect(await readAnalysisStream(body([LINES[0]!, err]), () => {})).toEqual({ type: "error", error: "Busy.", code: "ai:rate_limited" });
    expect(await readAnalysisStream(body([LINES[0]!]), () => {})).toBeNull();
  });
});
