import { STYLE_LIMITS, type Resume, type ResumeStyle } from "@jobtechuko/shared";
import { describe, expect, it } from "vitest";
import { fitCandidates, fitToOnePage } from "./fit";
import { getResumeSpec, getTemplateSpec } from "./index";
import { renderResumePdfChecked } from "./pdf";
import { bodySizePt } from "./style";
import { onePageResume, threePageResume } from "./test-fixtures";

const withStyle = (r: Resume, style?: ResumeStyle): Resume => ({ ...r, meta: { ...r.meta, style } });
const pages = async (r: Resume) => (await renderResumePdfChecked(r)).pages;
const fitsBy = (r: Resume) => async (style: ResumeStyle | undefined) => (await pages(withStyle(r, style))) === 1;

/** The one-page fixture plus summary text until it spills onto a second page (only just). */
async function justOverOnePage(): Promise<Resume> {
  const sentence = "Final-year student who builds web apps and APIs, writes tests and documents the work for the team. ";
  for (let n = 1; n <= 6; n++) {
    const r = { ...onePageResume, summary: sentence.repeat(n).trim().slice(0, 600) };
    if ((await pages(r)) === 2) return r;
  }
  // Still one page: add internship bullets until it isn't.
  let r: Resume = { ...onePageResume, summary: sentence.repeat(6).trim().slice(0, 600) };
  for (let i = 0; i < 20 && (await pages(r)) === 1; i++) {
    r = { ...r, experience: r.experience.map((e, j) => (j === 0 ? { ...e, bullets: [...e.bullets, `Extra detail ${i} about the internship work and its results.`] } : e)) };
  }
  return r;
}

describe("fitCandidates", () => {
  it("tightens one setting at a time, in order, within the limits and on the step grid", () => {
    const base = getTemplateSpec("modern");
    const list = fitCandidates(base, { bodySize: 120 });
    const first = (key: keyof ResumeStyle) => list.findIndex((s) => s[key] !== undefined && s[key] !== ({ bodySize: 120 } as ResumeStyle)[key]);
    expect(first("sectionSpacing")).toBe(0);
    expect(first("lineSpacing")).toBeGreaterThan(first("sectionSpacing"));
    expect(first("marginY")).toBeGreaterThan(first("lineSpacing"));
    expect(list.findIndex((s) => s.bodySize !== 120)).toBeGreaterThan(first("marginY"));
    for (const s of list) {
      expect(s.sectionSpacing ?? 100).toBeGreaterThanOrEqual(STYLE_LIMITS.sectionSpacing.min);
      expect(s.lineSpacing ?? 100).toBeGreaterThanOrEqual(STYLE_LIMITS.lineSpacing.min);
      expect(s.marginY ?? 1).toBeGreaterThanOrEqual(STYLE_LIMITS.margin.min);
      expect(bodySizePt(base, s)).toBeGreaterThanOrEqual(9);
      expect(Object.keys(s).every((k) => ["sectionSpacing", "lineSpacing", "marginY", "bodySize"].includes(k))).toBe(true);
    }
    expect(list.at(-1)).toMatchObject({ sectionSpacing: 50, lineSpacing: 90, marginY: 0.3 });
  });

  it("never shrinks text below 9pt (an 8.5pt template keeps its size)", () => {
    expect(fitCandidates(getTemplateSpec("classic"), undefined).every((s) => s.bodySize === undefined)).toBe(true);
  });
});

// Each case renders PDFs with react-pdf: slow under a full parallel `pnpm test`, hence 30 s like the other react-pdf tests.
describe("fitToOnePage", () => {
  it("already one page: nothing to do", async () => {
    expect(await fitToOnePage(getTemplateSpec("classic"), undefined, fitsBy(onePageResume))).toEqual({ kind: "already" });
  }, 30_000);

  it("fits a resume that just spills onto page 2, changing style only, as little as possible", async () => {
    const r = await justOverOnePage();
    expect(await pages(r)).toBe(2);
    const result = await fitToOnePage(getResumeSpec(r), undefined, fitsBy(r));
    expect(result.kind).toBe("fits");
    if (result.kind !== "fits") return;
    expect(await pages(withStyle(r, result.style))).toBe(1);
    // The candidate before it in the order didn't fit (first fit wins).
    const list = fitCandidates(getResumeSpec(r), undefined);
    const at = list.findIndex((s) => JSON.stringify(s) === JSON.stringify(result.style));
    if (at > 0) expect(await pages(withStyle(r, list[at - 1]))).toBe(2);
  }, 30_000);

  it("can't fit: changes nothing and says so", async () => {
    expect(await fitToOnePage(getTemplateSpec("classic"), undefined, fitsBy(threePageResume))).toEqual({ kind: "too-long" });
  }, 30_000);
});
