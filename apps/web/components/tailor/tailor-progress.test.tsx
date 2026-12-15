// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { MATCH_ROWS, PROPOSAL_ROWS } from "./tailor-action";
import { TailorProgress } from "./tailor-progress";

afterEach(cleanup);

for (const rows of [MATCH_ROWS, PROPOSAL_ROWS]) {
  it(`locks ${rows[0].label} while running and shows retry on failure`, async () => {
    const props = {
      rows, title: "Progress", hint: "Please wait", opener: { current: null },
      onClose: vi.fn(), onCancel: vi.fn(), onRetry: vi.fn(),
    };
    const running = { phase: "running", reached: "started", cancelling: false } as const;
    const { rerender } = render(<TailorProgress {...props} run={running} canCancel />);
    const dialog = await screen.findByRole("dialog", { name: "Progress" });
    for (const row of rows) expect(dialog.textContent).toContain(row.label);
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(props.onCancel).not.toHaveBeenCalled();
    expect(props.onClose).not.toHaveBeenCalled();
    const cancel = screen.getByRole("button", { name: "Cancel" });
    expect(cancel.closest('[data-slot="dialog-footer"]')).toBeTruthy();
    fireEvent.click(cancel);
    expect(props.onCancel).toHaveBeenCalledOnce();

    rerender(<TailorProgress {...props} run={{ ...running, reached: "answered" }} canCancel={false} />);
    expect(screen.queryByText("Cancel")).toBeNull();
    expect(dialog.textContent).toContain("this run counts");
    rerender(<TailorProgress {...props} run={{ phase: "error", error: "Network unavailable" }} canCancel={false} />);
    expect(screen.getByRole("alert").textContent).toContain("Network unavailable");
    fireEvent.click(screen.getByText("Try again"));
    expect(props.onRetry).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByText("Close"));
    expect(props.onClose).toHaveBeenCalledOnce();
    rerender(<TailorProgress {...props} run={{ phase: "idle" }} canCancel={false} />);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
}
