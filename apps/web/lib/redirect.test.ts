import { describe, expect, it } from "vitest";
import { safeNextPath } from "./redirect";

const FALLBACK = "/dashboard";

describe("safeNextPath", () => {
  it.each([
    ["/dashboard", "/dashboard"],
    ["/dashboard?intent=optimize&source=upload", "/dashboard?intent=optimize&source=upload"],
    ["/resume/abc?section=projects#top", "/resume/abc?section=projects#top"],
  ])("keeps same-origin path %j", (input, expected) => {
    expect(safeNextPath(input)).toBe(expected);
  });

  it.each([
    [null],
    [undefined],
    [""],
    ["dashboard"],
    ["https://evil.com"],
    ["//evil.com"],
    ["/\\evil.com"],
    ["\\\\evil.com"],
    ["javascript:alert(1)"],
  ])("rejects %j", (input) => {
    expect(safeNextPath(input)).toBe(FALLBACK);
  });

  // S1: browsers and the WHATWG URL parser strip tab/CR/LF, so these
  // would otherwise resolve to https://evil.com/.
  it.each([["/\t/evil.com"], ["/\n/evil.com"], ["/\r/evil.com"], ["/\t\t/evil.com/path"], ["/\u0000/evil.com"]])(
    "rejects control-character bypass %j",
    (input) => {
      expect(safeNextPath(input)).toBe(FALLBACK);
    },
  );

  it("never returns anything that resolves to another origin", () => {
    const attempts = ["/\t/evil.com", "/%09/evil.com", "/ /evil.com", "/.//evil.com", "/..//evil.com"];
    for (const attempt of attempts) {
      const resolved = new URL(safeNextPath(attempt), "https://jobtechuko.app");
      expect(resolved.origin).toBe("https://jobtechuko.app");
    }
  });

  it("uses a custom fallback", () => {
    expect(safeNextPath("//evil.com", "/login")).toBe("/login");
  });
});
