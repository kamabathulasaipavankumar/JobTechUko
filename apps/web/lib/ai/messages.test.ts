import { describe, expect, it } from "vitest";
import { aiErrorAttempts, aiErrorCode, aiErrorMessage, parseIdList } from "./messages";

const quota = (reason: string) => Object.assign(new Error("x"), { name: "QuotaError", reason });
const ai = (code: string) => Object.assign(new Error("x"), { name: "AiError", code });

describe("aiErrorMessage", () => {
  it("explains quota refusals, with the reset date for monthly quotas", () => {
    expect(aiErrorMessage(quota("quota_exhausted"), "2027-01-01")).toBe(
      "You've used this month's free allowance for this feature. It resets on 1 Jan.",
    );
    expect(aiErrorMessage(quota("daily_limit"))).toMatch(/midnight \(India time\)/);
    expect(aiErrorMessage(quota("global_cap"))).toMatch(/busy/);
    expect(aiErrorMessage(quota("consent_required"))).toMatch(/Privacy Policy/);
    expect(aiErrorMessage(quota("in_progress"))).toBe(
      "An email for this resume is already being drafted. Wait for it to finish, then try again.",
    );
    expect(aiErrorCode(quota("in_progress"))).toBe("quota:in_progress");
  });

  it("says nothing was charged when the call failed", () => {
    for (const code of ["provider_unavailable", "timeout", "invalid_output"]) {
      expect(aiErrorMessage(ai(code))).toMatch(/Nothing was used/);
    }
    expect(aiErrorMessage(ai("disabled"))).toMatch(/switched off/);
  });

  it("never echoes raw error text", () => {
    expect(aiErrorMessage(new Error("Groq said: secret stuff"))).toBe("Something went wrong. Please try again.");
    expect(aiErrorCode(new Error("boom"))).toBe("unknown:Error");
    expect(aiErrorCode(new TypeError("Priya's resume text"))).toBe("unknown:TypeError");
    expect(aiErrorCode(new Error("reserve_usage failed: 42501"))).toBe("ledger:reserve_usage failed: 42501");
    expect(aiErrorCode("text")).toBe("unknown");
    expect(aiErrorCode(new Error("SUPABASE_SECRET_KEY must be a secret key (sb_secret_…)"))).toBe("config:SUPABASE_SECRET_KEY");
    expect(aiErrorCode(ai("timeout"))).toBe("ai:timeout");
    expect(aiErrorCode(quota("global_cap"))).toBe("quota:global_cap");
  });
});

describe("parseIdList", () => {
  it("keeps only valid UUIDs", () => {
    const id = "6b3f7c2e-1d4a-4c8b-9e2f-0a1b2c3d4e5f";
    expect([...parseIdList(` ${id.toUpperCase()} , nope,,`)]).toEqual([id]);
    expect(parseIdList(undefined).size).toBe(0);
  });
});

describe("rate limits and attempt summaries", () => {
  it("a rate-limited call says to wait a minute and that nothing was used", () => {
    expect(aiErrorMessage(ai("rate_limited"))).toBe(
      "The AI is busy right now. Nothing was used from your allowance. Please try again in a minute.",
    );
  });

  it("aiErrorAttempts joins an AiError's attempts and ignores everything else", () => {
    const err = Object.assign(new Error("x"), { name: "AiError", code: "rate_limited", attempts: ["a: http 429", 7, "b: http 429"] });
    expect(aiErrorAttempts(err)).toBe("a: http 429 | b: http 429");
    expect(aiErrorAttempts(Object.assign(new Error("x"), { attempts: ["leak"] }))).toBe("");
    expect(aiErrorAttempts(null)).toBe("");
  });
});
