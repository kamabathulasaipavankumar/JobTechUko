// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { saveFailureReason } from "./save-feedback";
import { SaveStatus } from "./save-status";
import { useAutosave, type AutosaveStatus, type SaveResult } from "./use-autosave";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const NETWORK = "Couldn't save. Check your connection and try again.";

function renderStatus(status: AutosaveStatus, failure: string | null = null, onRetry = vi.fn()) {
  render(<SaveStatus status={status} failure={failure} invalidSections={[]} onRetry={onRetry} />);
  return onRetry;
}

describe("SaveStatus (U01)", () => {
  it("shows Not saved, a short reason and a keyboard-reachable Retry after a failed save", () => {
    const onRetry = renderStatus({ kind: "error", message: NETWORK });
    const status = screen.getByRole("status");
    expect(status.textContent).toContain("Not saved");
    expect(status.textContent).toContain("Check your connection");
    // Visible text, not only screen-reader text or a title.
    expect(status.querySelector(".sr-only")).toBeNull();
    const retry = screen.getByRole("button", { name: "Retry" });
    expect(retry.tagName).toBe("BUTTON");
    expect(retry.hasAttribute("disabled")).toBe(false);
    fireEvent.click(retry);
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("keeps Not saved while the student types on after a failure, instead of 'Unsaved changes'", () => {
    renderStatus({ kind: "pending" }, NETWORK);
    expect(screen.getByRole("status").textContent).toContain("Not saved");
    expect(screen.queryByText("Unsaved changes")).toBeNull();
    expect(screen.getByRole("button", { name: "Retry" }).hasAttribute("disabled")).toBe(false);
  });

  it("disables Retry while the retry is saving, so one click saves once", () => {
    renderStatus({ kind: "saving" }, NETWORK);
    expect(screen.getByRole("status").textContent).toContain("Not saved");
    const button = screen.getByRole("button", { name: "Saving…" });
    expect(button.hasAttribute("disabled")).toBe(true);
  });

  it("clears once a save succeeds", () => {
    renderStatus({ kind: "saved", at: new Date().toISOString() }, null);
    expect(screen.getByRole("status").textContent).toBe("Saved");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("a failure outranks sections with errors", () => {
    render(<SaveStatus status={{ kind: "error", message: NETWORK }} invalidSections={["Education"]} onRetry={() => {}} />);
    expect(screen.getByRole("status").textContent).toContain("Not saved");
  });

  it("turns each server message into a short reason", () => {
    expect(saveFailureReason(NETWORK)).toBe("Check your connection");
    expect(saveFailureReason("Resume not found. It may have been deleted.")).toBe("This resume may have been deleted");
    expect(saveFailureReason("Some details look invalid. Please check the highlighted fields.")).toBe("Check the highlighted fields");
    expect(saveFailureReason("Something else")).toBe("Try again in a moment");
  });
});

describe("useAutosave failure (U01)", () => {
  it("remembers the failure while the student types on, and Retry saves the latest document once", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const save = vi.fn<(doc: string) => Promise<SaveResult>>().mockRejectedValue(new Error("offline"));
    const { result } = renderHook(() => useAutosave(save, 1500));

    act(() => result.current.schedule("v1"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1500);
    });
    expect(result.current.status).toEqual({ kind: "error", message: NETWORK });
    expect(result.current.failure).toBe(NETWORK);

    // Typing on: the status goes back to pending, the failure stays.
    act(() => result.current.schedule("v2"));
    expect(result.current.status.kind).toBe("pending");
    expect(result.current.failure).toBe(NETWORK);

    // Back online; Retry before the debounce ends saves v2 at once, and only once.
    save.mockResolvedValue({ ok: true, savedAt: "2026-12-29T10:00:00.000Z" });
    await act(async () => {
      result.current.retry();
      await vi.advanceTimersByTimeAsync(3000);
    });
    expect(save.mock.calls.map(([doc]) => doc)).toEqual(["v1", "v2"]);
    expect(result.current.status).toEqual({ kind: "saved", at: "2026-12-29T10:00:00.000Z" });
    expect(result.current.failure).toBeNull();
  });
});

describe("useAutosave leave-page warning", () => {
  const leaving = () => {
    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  };

  it("warns after a failed save until a save succeeds", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const save = vi.fn<(doc: string) => Promise<SaveResult>>().mockResolvedValue({ ok: false, error: NETWORK });
    const { result } = renderHook(() => useAutosave(save, 1500));
    expect(leaving()).toBe(false);

    act(() => result.current.schedule("v1"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1500);
    });
    // Nothing pending or in flight: only the failure is left, and it still warns.
    expect(result.current.status.kind).toBe("error");
    expect(leaving()).toBe(true);

    save.mockResolvedValue({ ok: true, savedAt: "2026-12-29T10:00:00.000Z" });
    await act(async () => {
      result.current.retry();
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(result.current.status.kind).toBe("saved");
    expect(leaving()).toBe(false);
  });
});
