import { describe, expect, it } from "vitest";
import { LAYOUT_SKIP_MESSAGES, layoutMessage } from "./layout-message";

describe("layoutMessage", () => {
  it("says the layout was detected when there is a profile", () => {
    expect(layoutMessage({ hasProfile: true })).toMatchObject({ tone: "detected", title: "Your original layout was detected" });
  });

  it("explains every skip reason in plain words and points at the templates", () => {
    for (const reason of Object.keys(LAYOUT_SKIP_MESSAGES) as (keyof typeof LAYOUT_SKIP_MESSAGES)[]) {
      const message = layoutMessage({ hasProfile: false, reason })!;
      expect(message.tone).toBe("fallback");
      expect(message.body).toMatch(/^Your content is imported/);
      expect(message.body).toMatch(/ Pick a template below; you can change it any time\.$/);
      // Plain language: no codes, no jargon from the detector.
      expect(message.body).not.toMatch(/_|confidence|profile|geometry/i);
    }
    expect(layoutMessage({ hasProfile: false, reason: "two_column" })!.body).toBe(
      "Your content is imported. Your PDF uses two columns; our templates use one column so ATS software reads everything in the right order. Pick a template below; you can change it any time.",
    );
  });

  it("says nothing for pasted text (no file, no reason)", () => {
    expect(layoutMessage({ hasProfile: false })).toBeNull();
  });
});
