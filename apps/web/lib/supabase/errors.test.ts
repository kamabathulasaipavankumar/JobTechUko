import { describe, expect, it } from "vitest";
import { dbErrorSummary } from "./errors";

describe("dbErrorSummary", () => {
  it("gives the code, message and hint, never details", () => {
    expect(
      dbErrorSummary({
        code: "PGRST200",
        message: "Could not find a relationship between 'resumes' and 'resumes' in the schema cache",
        hint: null,
        details: "Searched … using the hint 'x'",
      } as never),
    ).toBe("PGRST200: Could not find a relationship between 'resumes' and 'resumes' in the schema cache");
    expect(dbErrorSummary({ code: "42501", message: "permission denied for table resumes", hint: "Grant  the\nprivileges" })).toBe(
      "42501: permission denied for table resumes: hint: Grant the privileges",
    );
    expect(dbErrorSummary(null)).toBe("unknown error");
    expect(dbErrorSummary({ message: "x".repeat(500) })).toHaveLength("no code: ".length + 300);
  });
});
