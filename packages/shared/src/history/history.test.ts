import { describe, expect, it } from "vitest";
import { COALESCE_MS, HISTORY_LIMIT, emptyHistory, recordChange, redoStep, undoStep, type History } from "./history";

const typing = (h: History<string>, prev: string, at: number, group = "projects") =>
  recordChange(h, prev, { label: "typing", group, at });

describe("document history", () => {
  it("undo returns the previous document and redo the undone one", () => {
    let h = recordChange(emptyHistory<string>(), "a", { label: "edit", at: 0 }); // a -> b
    h = recordChange(h, "b", { label: "edit 2", at: 5000 }); // b -> c
    const u1 = undoStep(h, "c")!;
    expect([u1.value, u1.label]).toEqual(["b", "edit 2"]);
    const u2 = undoStep(u1.history, "b")!;
    expect(u2.value).toBe("a");
    expect(undoStep(u2.history, "a")).toBeNull();
    const r1 = redoStep(u2.history, "a")!;
    expect(r1.value).toBe("b");
    const r2 = redoStep(r1.history, "b")!;
    expect(r2.value).toBe("c");
    expect(redoStep(r2.history, "c")).toBeNull();
  });

  it("groups typing in the same section within a second into one step", () => {
    let h = typing(emptyHistory<string>(), "", 0);
    h = typing(h, "H", 300);
    h = typing(h, "He", 300 + COALESCE_MS - 1); // still within a second of the last keystroke
    expect(h.past).toHaveLength(1);
    expect(undoStep(h, "Hel")!.value).toBe("");
  });

  it("a pause, another section or an ungrouped change starts a new step", () => {
    let h = typing(emptyHistory<string>(), "", 0);
    h = typing(h, "a", 0 + COALESCE_MS); // pause
    h = typing(h, "ab", COALESCE_MS + 100, "education"); // other section
    h = recordChange(h, "abc", { label: "Suggestion applied", at: COALESCE_MS + 200 }); // ungrouped
    h = typing(h, "abcd", COALESCE_MS + 300); // ungrouped change reset grouping
    expect(h.past.map((e) => e.value)).toEqual(["", "a", "ab", "abc", "abcd"]);
  });

  it("a new change clears redo", () => {
    const h = recordChange(emptyHistory<string>(), "a", { label: "edit", at: 0 });
    const undone = undoStep(h, "b")!;
    expect(undone.history.future).toHaveLength(1);
    const after = recordChange(undone.history, "a", { label: "edit", at: 9000 });
    expect(after.future).toHaveLength(0);
  });

  it("keeps at most HISTORY_LIMIT steps, dropping the oldest", () => {
    let h = emptyHistory<number>();
    for (let i = 0; i < HISTORY_LIMIT + 10; i++) h = recordChange(h, i, { label: "edit", at: i * 5000 });
    expect(h.past).toHaveLength(HISTORY_LIMIT);
    expect(h.past[0]!.value).toBe(10);
  });
});
