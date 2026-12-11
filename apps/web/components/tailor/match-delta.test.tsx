import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MatchDelta, matchDeltaText } from "./match-delta";

const spoken = (html: string) => /<span class="sr-only">([^<]*)<\/span>/.exec(html)?.[1];
const shown = (html: string) => html.replace(/<span class="sr-only">[^<]*<\/span>/, "").replace(/<[^>]+>/g, "");

describe("MatchDelta", () => {
  it("reads naturally when the score moved: an arrow on screen, “to” for screen readers, never run together", () => {
    expect(matchDeltaText(58, 63)).toEqual({ shown: "Match with this job: 58 → 63 (up 5)", spoken: "Match with this job: 58 to 63, up 5" });
    expect(matchDeltaText(60, 52).spoken).toBe("Match with this job: 60 to 52, down 8");
    const html = renderToStaticMarkup(<MatchDelta before={58} after={63} />);
    expect(spoken(html)).toBe("Match with this job: 58 to 63, up 5");
    expect(shown(html)).toBe("Match with this job: 58 → 63 (up 5)");
    expect(html).toMatch(/<span aria-hidden="true"[^>]*>.*→/); // the arrow is never read
  });

  it("keeps the trend icon on the first word's line (never alone when the text wraps)", () => {
    const html = renderToStaticMarkup(<MatchDelta before={65} after={69} />);
    expect(html).toMatch(/<span class="whitespace-nowrap" data-match-trend="">\s*<svg[^>]*>.*?<\/svg>Match<\/span> with this job: 65 → 69 \(up 4\)/);
    expect(html).not.toContain("flex-wrap");
  });

  it("says “no change yet” with one number when nothing moved", () => {
    const html = renderToStaticMarkup(<MatchDelta before={58} after={58} />);
    expect(spoken(html)).toBe("Match with this job: 58, no change yet");
    expect(shown(html)).toBe("Match with this job: 58 (no change yet)");
    expect(shown(html)).not.toMatch(/5858/);
  });

  it("says why there's no score", () => {
    expect(spoken(renderToStaticMarkup(<MatchDelta before={null} after={null} />))).toBe("Not enough technical terms to score this job.");
  });
});

describe("other score displays never run numbers and words together", () => {
  it("the score ring reads “63, Fair match”", async () => {
    const { ScoreRing } = await import("@/components/editor/analysis/score-ring");
    const text = renderToStaticMarkup(<ScoreRing score={63} band="good" label="Fair match" />).replace(/<[^>]+>/g, "");
    expect(text).toBe("63, Fair match");
  });
});
