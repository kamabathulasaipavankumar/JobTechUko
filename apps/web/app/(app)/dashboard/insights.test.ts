import { describe, expect, it } from "vitest";
import { dashboardInsights } from "./insights";

type Item = Parameters<typeof dashboardInsights>[0][number];
const hint = (text: string, points: number) => ({ id: text, text, target: "education" as const, points });
const item = (id: string, title: string, hints: ReturnType<typeof hint>[], placeholders = 0): Item =>
  ({
    id,
    title,
    updatedAt: "",
    updatedLabel: "",
    updatedTitle: "",
    pages: 1,
    tailored: null,
    card: { hints, placeholders } as unknown as Item["card"],
  }) as Item;

describe("dashboardInsights", () => {
  it("groups the same fix across resumes, linking to the first", () => {
    const rows = dashboardInsights([
      item("a", "Backend", [hint("Add your degree", 8), hint("Add a summary", 5)]),
      item("b", "Frontend", [hint("Add your degree", 6)], 2),
    ]);
    expect(rows.map((r) => [r.text, r.where, r.href])).toEqual([
      ["Fill 2 placeholders", "Frontend", "/resume/b?fill=1"],
      ["Add your degree", "2 resumes · up to +8 pts", "/resume/a?section=education"],
      ["Add a summary", "Backend · +5 pts", "/resume/a?section=education"],
    ]);
    expect(new Set(rows.map((r) => r.key)).size).toBe(rows.length);
  });
});
