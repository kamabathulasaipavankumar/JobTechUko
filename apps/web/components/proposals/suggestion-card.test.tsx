import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ReorderLists } from "@/components/tailor/reorder-card";
import { SuggestionCard } from "./suggestion-card";

const noop = () => {};
const reorder = (status: "pending" | "fixed" | "stale") =>
  renderToStaticMarkup(
    <SuggestionCard
      id="r1"
      location="Projects · Library API · bullets"
      priority="low"
      status={status}
      whatToImprove={<ReorderLists now={["A", "B"]} after={["B", "A"]} />}
      why="Leads Library API with the point that matches this job best (React)."
      actions={{ kind: "reorder", onAccept: noop, onDecline: noop }}
      onUndo={noop}
      onShowInPreview={noop}
      onHighlight={noop}
    />,
  );

describe("SuggestionCard: reorder variant", () => {
  it("is a New order card with Now / After lists and Accept / Decline, nothing to edit", () => {
    const html = reorder("pending");
    expect(html).toContain('aria-label="New order: Projects · Library API · bullets"');
    expect(html).toContain("New order");
    expect(html).toMatch(/Now<\/p>.*After<\/p>/);
    expect(html).toContain('aria-label="Accept new order: Projects · Library API · bullets"');
    expect(html).toContain('aria-label="Decline new order: Projects · Library API · bullets"');
    expect(html).not.toContain("Edit:");
    expect(html).not.toMatch(/>AI</);
  });

  it("accepted: Undo instead of the actions; stale: Accept disabled", () => {
    expect(reorder("fixed")).toContain('aria-label="Undo: Projects · Library API · bullets"');
    expect(reorder("fixed")).not.toContain("Accept new order");
    expect(reorder("stale")).toMatch(/<button[^>]*disabled=""[^>]*aria-label="Accept new order/);
  });
});
