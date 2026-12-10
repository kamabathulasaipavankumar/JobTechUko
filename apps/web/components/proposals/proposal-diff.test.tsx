import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ProposalDiff } from "./proposal-diff";

/** Text content of the markup (what Playwright's toContainText reads), tags dropped. */
const text = (html: string) => html.replace(/<[^>]+>/g, "").replace(/&quot;/g, '"').replace(/&#x27;/g, "'");

describe("ProposalDiff", () => {
  const before = "Built the tracker for two seasons.";
  const after = "Built the tracker for two seasons for [N] users.";

  it("keeps each side's sentence whole, with a screen-reader note AFTER it listing the changes", () => {
    const html = renderToStaticMarkup(<ProposalDiff op="replace" before={before} after={after} />);
    // The whole new sentence appears as one run of text (no labels inside it).
    expect(text(html)).toContain(after);
    expect(text(html)).toContain(before);
    expect(html).toContain('<p class="sr-only">Added: “for [N] users.”</p>');
    // Changed words are still marked for sighted users (underline / strike-through, not colour only).
    expect(html).toMatch(/<ins [^>]*underline[^>]*>for \[N\] users\.<\/ins>/);
  });

  it("notes removed words on the Before side", () => {
    const html = renderToStaticMarkup(<ProposalDiff op="replace" before="Built a fast REST API." after="Built a REST API." />);
    expect(html).toMatch(/<del [^>]*>fast <\/del>/);
    expect(html).toContain('<p class="sr-only">Removed: “fast”</p>');
    expect(html).not.toContain("Added:");
  });
});
