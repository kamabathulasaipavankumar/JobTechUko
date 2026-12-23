// @vitest-environment happy-dom
import { createEmptyResume, type Resume } from "@jobtechuko/shared";
import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useEditorDocument } from "./use-editor-document";

const SUMMARY = "Final-year IT student who builds web apps for campus groups.";

function setup(experience: Resume["experience"] = []) {
  const schedule = vi.fn<(doc: Resume) => void>();
  const initialData = createEmptyResume({ fullName: "Test Student", email: "student@example.com" });
  initialData.experience = experience;
  const hook = renderHook(() => useEditorDocument({ initialData, schedule }));
  // The Summary form, as registered by SummaryForm: a reset echoes the value back (the "echo").
  hook.result.current.registry.register("summary", {
    read: () => ({ valid: true, value: hook.result.current.docRef.current.summary }),
    reset: (value) => hook.result.current.update({ summary: value as string | undefined }),
    reveal: () => {},
  });
  const savedLast = () => schedule.mock.calls.at(-1)![0];
  return { hook, schedule, savedLast };
}

afterEach(() => vi.useRealTimers());

describe("useEditorDocument history", () => {
  it("undo and redo separate a reorder from an immediate edit of the moved entry", () => {
    vi.useFakeTimers({ now: 1_000_000 });
    const first: Resume["experience"][number] = {
      id: "job-a", type: "full_time", role: "Developer", organization: "Example", remote: false, bullets: [],
    };
    const moved = { ...first, id: "job-b", role: "Tester" };
    const edited = { ...moved, role: "Test engineer" };
    const { hook } = setup([first, moved]);
    const entries = () => hook.result.current.docRef.current.experience;

    act(() => hook.result.current.update({ experience: [moved, first] }));
    act(() => hook.result.current.update({ experience: [edited, first] }));
    expect(entries()).toEqual([edited, first]);

    act(() => void hook.result.current.undo());
    expect(entries()).toEqual([moved, first]);
    act(() => void hook.result.current.undo());
    expect(entries()).toEqual([first, moved]);
    act(() => void hook.result.current.redo());
    expect(entries()).toEqual([moved, first]);
    act(() => void hook.result.current.redo());
    expect(entries()).toEqual([edited, first]);
  });

  it("a template change right after a redo is its own undo step: undo keeps the summary (CI flake, workspace.spec)", () => {
    vi.useFakeTimers({ now: 1_000_000 });
    const { hook, savedLast } = setup();
    const doc = () => hook.result.current.docRef.current;

    act(() => hook.result.current.update({ summary: SUMMARY })); // typing
    vi.advanceTimersByTime(2000);
    act(() => void hook.result.current.undo());
    expect(doc().summary).toBeFalsy();
    vi.advanceTimersByTime(2000);
    act(() => void hook.result.current.redo());
    expect(doc().summary).toBe(SUMMARY);

    // Within the 400 ms echo window of that redo: a deliberate change, not an echo.
    vi.advanceTimersByTime(100);
    act(() => hook.result.current.update({ meta: { ...doc().meta, templateId: "modern" } }, { label: "template change" }));
    expect(doc().meta.templateId).toBe("modern");

    act(() => void hook.result.current.undo());
    expect(doc().meta.templateId).not.toBe("modern");
    expect(doc().summary).toBe(SUMMARY); // was lost: undo went back to before the typing
    expect(savedLast().summary).toBe(SUMMARY); // and that summary-less document was what autosave saved
    expect(savedLast().meta.templateId).toBe(doc().meta.templateId);
  });

  it("a reset form's echo inside the window still records no step (redo survives)", () => {
    vi.useFakeTimers({ now: 1_000_000 });
    const { hook } = setup();
    act(() => hook.result.current.update({ summary: SUMMARY }));
    vi.advanceTimersByTime(2000);
    act(() => void hook.result.current.undo());
    // The Summary form reports its cleaned value back (e.g. "" for undefined): an echo.
    vi.advanceTimersByTime(50);
    act(() => hook.result.current.update({ summary: "" }));
    expect(hook.result.current.canRedo).toBe(true);
    act(() => void hook.result.current.redo());
    expect(hook.result.current.docRef.current.summary).toBe(SUMMARY);
  });
});
