import { describe, expect, it } from "vitest";
import { tailorHref } from "./tailor-href";

describe("tailorHref", () => {
  it("opens the Tailoring mode, with the job when there is one", () => {
    expect(tailorHref("r1")).toBe("/resume/r1?view=tailoring");
    expect(tailorHref("r1", null)).toBe("/resume/r1?view=tailoring");
    expect(tailorHref("r1", "00000000-0000-4000-8000-000000000001")).toBe(
      "/resume/r1?view=tailoring&job=00000000-0000-4000-8000-000000000001",
    );
  });
});
