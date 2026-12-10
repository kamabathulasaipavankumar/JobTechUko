import { describe, expect, it } from "vitest";
import { sampleResume } from "../fixtures/sample-resume";
import { formatRelativeTime } from "../format/relative-time";
import { ResumeSchema } from "../schemas/resume";
import { scoreStrength } from "../strength/score";
import { CARD_THUMB_MAX_BYTES, CARD_VERSION, buildResumeCard, readResumeCard, thumbResume } from "./card";
import { currentPageBreaks, storedPageCount, validPageBreaks } from "./page-breaks";
import { DASHBOARD_PAGE_SIZE, dashboardSearch, ilikeContains, parseDashboardQuery } from "./query";

const sample = () => ResumeSchema.parse(sampleResume);
// The fixtures are ASCII, so characters = bytes.
const bytes = (v: unknown) => JSON.stringify(v).length;

describe("resume card", () => {
  it("holds the strength, top 2 hints, placeholders and a valid thumbnail", () => {
    const r = ResumeSchema.parse({ ...sampleResume, summary: `${sampleResume.summary} Used by [N] students.` });
    const card = buildResumeCard(r, "1:abc");
    const strength = scoreStrength(r);
    expect(card.v).toBe(CARD_VERSION);
    expect(card.strength).toBe(strength.score);
    expect(card.band).toBe(strength.band);
    expect(card.hints).toEqual(strength.hints.slice(0, 2).map(({ id, text, target, points }) => ({ id, text, target, points })));
    expect(card.placeholders).toBe(1);
    expect(card.firstPlaceholder).toBe("[N]");
    expect(card.layoutKey).toBe("1:abc");
    expect(readResumeCard(JSON.parse(JSON.stringify(card)))).toEqual(card);
    expect(bytes(card)).toBeLessThan(16_384); // the DB check
  });

  it("an older or malformed card reads as null, so it is recomputed", () => {
    const card = buildResumeCard(sample(), "k");
    expect(readResumeCard({ ...card, v: CARD_VERSION - 1 })).toBeNull();
    expect(readResumeCard({ ...card, v: CARD_VERSION + 1 })).toBeNull();
    expect(readResumeCard({ v: CARD_VERSION })).toBeNull();
    expect(readResumeCard(null)).toBeNull();
  });

  it("the thumbnail drops the font (app font) and keeps the template and other style", () => {
    const r = ResumeSchema.parse({ ...sampleResume, meta: { templateId: "modern", style: { font: "tinos", accent: "teal" } } });
    const thumb = thumbResume(r);
    expect(thumb.meta.templateId).toBe("modern");
    expect(thumb.meta.style).toEqual({ accent: "teal" });
    expect(ResumeSchema.safeParse(thumb).success).toBe(true);
  });

  it("the thumbnail of a large resume stays under the size limit and valid", () => {
    const long = "Designed and built a feature end to end with tests, docs and a careful rollout to every user. ".repeat(3).slice(0, 300);
    const big = ResumeSchema.parse({
      ...sampleResume,
      summary: "S".repeat(600),
      experience: Array.from({ length: 6 }, (_, i) => ({
        id: `e${i}`, type: "internship", role: "Intern", organization: "Example Pvt. Ltd.", bullets: Array(8).fill(long),
      })),
      projects: Array.from({ length: 6 }, (_, i) => ({
        id: `p${i}`, name: `Project ${i}`, description: "D".repeat(500), techStack: Array(15).fill("Tech"), bullets: Array(6).fill(long),
      })),
      achievements: Array.from({ length: 8 }, (_, i) => ({ id: `a${i}`, title: "T".repeat(150), description: "D".repeat(300) })),
      extracurriculars: Array.from({ length: 8 }, (_, i) => ({ id: `x${i}`, title: "T".repeat(150), description: "D".repeat(300) })),
    });
    expect(bytes(big)).toBeGreaterThan(CARD_THUMB_MAX_BYTES * 3);
    const thumb = thumbResume(big);
    expect(bytes(thumb)).toBeLessThanOrEqual(CARD_THUMB_MAX_BYTES);
    expect(ResumeSchema.safeParse(thumb).success).toBe(true);
    expect(thumb.personal.fullName).toBe(big.personal.fullName);
    expect(thumb.experience.length).toBeGreaterThan(0); // the top of page 1 stays
  });

  it("a typical resume's thumbnail is a few KB", () => {
    expect(bytes(thumbResume(sample()))).toBeLessThan(CARD_THUMB_MAX_BYTES);
  });
});

describe("stored page breaks", () => {
  it("accepts strictly increasing positive integers below the block count", () => {
    expect(validPageBreaks([], 10)).toEqual([]);
    expect(validPageBreaks([4, 9], 10)).toEqual([4, 9]);
  });

  it.each([
    ["not an array", "4,9"],
    ["zero", [0]],
    ["negative", [-1]],
    ["fraction", [2.5]],
    ["NaN", [Number.NaN]],
    ["repeated", [3, 3]],
    ["unordered", [5, 3]],
    ["at the block count", [10]],
    ["a string", ["3"]],
  ])("refuses %s", (_label, breaks) => {
    expect(validPageBreaks(breaks, 10)).toBeNull();
  });

  it("refuses more than 50, even when they are below the block count", () => {
    expect(validPageBreaks(Array.from({ length: 51 }, (_, i) => i + 1), 1000)).toBeNull();
    expect(validPageBreaks(Array.from({ length: 50 }, (_, i) => i + 1), 1000)).toHaveLength(50);
  });

  it("apply only to the same layout key; 1 page is []", () => {
    expect(storedPageCount({ key: "k1", breaks: [] }, "k1")).toBe(1);
    expect(storedPageCount({ key: "k1", breaks: [12] }, "k1")).toBe(2);
    expect(storedPageCount({ key: "k1", breaks: [12] }, "k2")).toBeNull();
    expect(storedPageCount(null, "k1")).toBeNull();
    expect(currentPageBreaks({ key: "k1" }, "k1")).toBeNull();
    expect(currentPageBreaks({ key: "k1", breaks: [3] }, "k1")).toEqual([3]);
  });
});

describe("dashboard query", () => {
  it("parses the URL with safe defaults", () => {
    expect(parseDashboardQuery({})).toEqual({ q: "", sort: "updated", filter: "all", kind: "all", limit: DASHBOARD_PAGE_SIZE });
    expect(parseDashboardQuery({ q: "  data\u0000 analyst  ", sort: "name", filter: "strong", kind: "tailored", limit: "24" })).toEqual({
      q: "data analyst",
      sort: "name",
      filter: "strong",
      kind: "tailored",
      limit: 24,
    });
    expect(parseDashboardQuery({ kind: "copies" }).kind).toBe("all");
    expect(parseDashboardQuery({ sort: "evil", filter: "x", limit: "-5" }).sort).toBe("updated");
    expect(parseDashboardQuery({ limit: "100000" }).limit).toBe(60);
    expect(parseDashboardQuery({ limit: "13" }).limit).toBe(24);
    expect(parseDashboardQuery({ q: "x".repeat(500) }).q).toHaveLength(100);
    expect(parseDashboardQuery({ q: ["a", "b"] }).q).toBe("a");
  });

  it("builds the search string without defaults", () => {
    expect(dashboardSearch({ q: "", sort: "updated", filter: "all", kind: "all", limit: 12 })).toBe("");
    expect(dashboardSearch({ kind: "base" })).toBe("?kind=base");
    expect(dashboardSearch({ q: "a&b", sort: "name", limit: 24 })).toBe("?q=a%26b&sort=name&limit=24");
  });

  it("escapes ILIKE wildcards", () => {
    expect(ilikeContains("100%_done\\")).toBe("%100\\%\\_done\\\\%");
    expect(ilikeContains("plain")).toBe("%plain%");
  });
});

describe("formatRelativeTime", () => {
  const now = new Date("2026-12-09T12:00:00Z"); // 17:30 in India
  const ago = (ms: number) => new Date(now.getTime() - ms).toISOString();
  const MIN = 60_000;
  it.each([
    [0, "just now"],
    [-5 * MIN, "just now"],
    [30_000, "just now"],
    [MIN, "1 minute ago"],
    [5 * MIN, "5 minutes ago"],
    [60 * MIN, "1 hour ago"],
    [3 * 60 * MIN, "3 hours ago"],
    [20 * 60 * MIN, "yesterday"], // 21:30 the previous day, India time
    [3 * 24 * 60 * MIN, "3 days ago"],
    [29 * 24 * 60 * MIN, "29 days ago"],
    [40 * 24 * 60 * MIN, "30 Oct 2026"],
  ])("%d ms ago → %s", (ms, text) => {
    expect(formatRelativeTime(ago(ms), now)).toBe(text);
  });

  it("uses India calendar days for yesterday", () => {
    // 00:10 India time today vs 23:50 yesterday: 20 minutes, not "yesterday".
    const midnight = new Date("2026-12-08T18:40:00Z");
    expect(formatRelativeTime("2026-12-08T18:20:00Z", midnight)).toBe("20 minutes ago");
    // 2 hours across India midnight: yesterday.
    expect(formatRelativeTime("2026-12-08T16:40:00Z", midnight)).toBe("yesterday");
  });

  it("an invalid date is empty", () => {
    expect(formatRelativeTime("nope", now)).toBe("");
  });
});
