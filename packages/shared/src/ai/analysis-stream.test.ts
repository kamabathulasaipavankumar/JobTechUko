import { describe, expect, it } from "vitest";
import { createLineSplitter, parseAnalysisEvent } from "./analysis-stream";

describe("analysis stream (NDJSON)", () => {
  it("splits chunks into whole lines, however the network cuts them", () => {
    const split = createLineSplitter();
    expect(split.push('{"type":"progress","st')).toEqual([]);
    expect(split.push('ep":"started"}\n{"type":"progress","step":"answered"}\n{"ty')).toEqual([
      '{"type":"progress","step":"started"}',
      '{"type":"progress","step":"answered"}',
    ]);
    expect(split.push('pe":"error","error":"Busy."}')).toEqual([]);
    expect(split.end()).toEqual(['{"type":"error","error":"Busy."}']);
    expect(split.end()).toEqual([]);
  });

  it("parses known events and ignores anything else", () => {
    expect(parseAnalysisEvent('{"type":"progress","step":"checked"}')).toEqual({ type: "progress", step: "checked" });
    expect(parseAnalysisEvent('{"type":"error","error":"Cancelled.","code":"cancelled"}')).toMatchObject({ code: "cancelled" });
    expect(parseAnalysisEvent('{"type":"progress","step":"thinking"}')).toBeNull();
    expect(parseAnalysisEvent("not json")).toBeNull();
    expect(parseAnalysisEvent('{"type":"done","analysis":{}}')).toBeNull(); // must be a valid stored analysis
  });
});
