import { describe, expect, it } from "vitest";
import { postingSource, postingUrl, trackedJobSchema, withAppliedDate } from "./tracked-jobs";

const job = { company: " Example ", role: "Engineer" };
describe("tracker fields", () => {
  it("normalizes blanks and enforces the database limits", () => {
    expect(trackedJobSchema.parse({ ...job, notes: " ", url: "", work_mode: "", applied_on: "" }))
      .toMatchObject({ company: "Example", status: "saved", notes: null, url: null, work_mode: null, applied_on: null });
    for (const [key, limit] of Object.entries({ company: 150, role: 200, location: 150, notes: 4000, description: 15000 })) {
      expect(trackedJobSchema.safeParse({ ...job, [key]: "a".repeat(limit) }).success).toBe(true);
      expect(trackedJobSchema.safeParse({ ...job, [key]: "a".repeat(limit + 1) }).success).toBe(false);
    }
    for (const bad of [{ role: " " }, { status: "applied" }, { status: "pending" }, { work_mode: "home" },
      { source: "unknown" }, { applied_on: "2026-02-30" }, { copy_id: "forged" }])
      expect(trackedJobSchema.safeParse({ ...job, ...bad }).success).toBe(false);
  });
  it("defaults only missing applied dates at India midnight and keeps backdated values", () => {
    const date = new Date("2026-12-01T18:30:00Z");
    expect(withAppliedDate({ status: "applied", applied_on: null }, date).applied_on).toBe("2026-12-02");
    expect(withAppliedDate({ status: "offer", applied_on: "2025-11-11" }, date).applied_on).toBe("2025-11-11");
    expect(withAppliedDate({ status: "saved", applied_on: null }, date).applied_on).toBeNull();
  });
  it.each(["javascript:alert(1)", "https://user@jobs.com", "ftp://jobs.com", "http://localhost", "http://127.1",
    "https://[::1]", "https://a.local", "https://foo..com", "https://foo.com:99999", "https://bad host", "https://foo.com/\\bad",
    "https://example.com/" + "a".repeat(2048)])("rejects unsafe or malformed link %#", url => {
    expect(postingUrl(url)).toBeNull();
  });
  it.each([["in.linkedin.com", "linkedin"], ["www.naukri.com", "naukri"], ["in.indeed.com", "indeed"],
    ["hiring.cafe", "hiringcafe"], ["notlinkedin.com", "other"], ["linkedin.com.example.org", "other"]])
    ("detects %s by host only", (host, expected) => {
      expect(postingSource("http://" + host + "/linkedin.com")).toBe(expected);
    });
});
