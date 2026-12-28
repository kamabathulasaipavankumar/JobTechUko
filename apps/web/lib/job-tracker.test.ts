import { expect, it } from "vitest";
import { fullDescription, trackedHref } from "./job-tracker";

it("requires complete text within the tailoring limits", () => {
  for (const n of [0, 299, 15001]) expect(fullDescription("x".repeat(n))).toBe(false);
  for (const n of [300, 15000]) expect(fullDescription("x".repeat(n))).toBe(true);
  for (const suffix of ["…", "...", " Read more", " [truncated]"])
    expect(fullDescription("x".repeat(350) + suffix)).toBe(false);
});

it("keeps tracker identity separate from previously matched jobs", () => {
  expect(trackedHref("base", "tracker")).toBe("/resume/base?view=tailoring&tracked=tracker");
});
