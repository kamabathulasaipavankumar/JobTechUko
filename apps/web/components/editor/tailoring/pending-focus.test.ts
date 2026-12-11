import { describe, expect, it } from "vitest";
import { settlePendingFocus, type Focusable } from "./pending-focus";

const element = (connected = true) => {
  const calls: string[] = [];
  const el: Focusable & { calls: string[] } = { isConnected: connected, focus: () => calls.push("focus"), calls };
  return el;
};

describe("settlePendingFocus", () => {
  it("nothing pending: nothing happens", () => {
    const heading = element();
    expect(settlePendingFocus(null, () => heading)).toBeNull();
    expect(heading.calls).toEqual([]);
  });

  it("the CI case: the commit that renders the heading hasn't happened yet, so it stays pending", () => {
    expect(settlePendingFocus("match", () => null)).toBe("match");
    expect(settlePendingFocus("match", () => element(false))).toBe("match"); // created, not in the document
  });

  it("focuses once the heading is mounted, exactly once", () => {
    const heading = element();
    // Commit 1: the request resolved, the match isn't rendered yet.
    let pending = settlePendingFocus<"match" | "changes">("match", () => null);
    // Commit 2: the match card is mounted and the job description folded away.
    pending = settlePendingFocus(pending, (t) => (t === "match" ? heading : null));
    expect(pending).toBeNull();
    // Later commits (cards, save bar) don't focus it again.
    pending = settlePendingFocus(pending, () => heading);
    expect(heading.calls).toEqual(["focus"]);
  });

  it("finds the element for the pending target", () => {
    const match = element();
    const changes = element();
    settlePendingFocus<"match" | "changes">("changes", (t) => (t === "match" ? match : changes));
    expect(match.calls).toEqual([]);
    expect(changes.calls).toEqual(["focus"]);
  });
});
