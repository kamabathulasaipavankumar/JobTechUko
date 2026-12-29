// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { QuickActions } from "./quick-actions";

afterEach(cleanup);

it("offers no unavailable actions, and Fit to one page only while the preview has more than one page (U02)", () => {
  const { rerender } = render(<QuickActions pageCount={1} onFitToOnePage={vi.fn()} onOpenTemplates={vi.fn()} />);
  expect(screen.queryByText(/Coming with Chat/)).toBeNull();
  expect(screen.queryByText(/Make it one page|Strengthen my summary|Add numbers/)).toBeNull();
  expect(screen.queryByRole("button", { name: "Fit to one page" })).toBeNull();
  expect(screen.getByRole("button", { name: "Try another template" })).toBeTruthy();
  rerender(<QuickActions pageCount={2} onFitToOnePage={vi.fn()} onOpenTemplates={vi.fn()} />);
  expect(screen.getByRole("button", { name: "Fit to one page" })).toBeTruthy();
});

it("runs the existing fit and shows its message", async () => {
  const fit = vi.fn().mockResolvedValue("Done: it fits on one page now. Undo brings the previous look back.");
  render(<QuickActions pageCount={2} onFitToOnePage={fit} onOpenTemplates={vi.fn()} />);
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Fit to one page" }));
  });
  expect(fit).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("status").textContent).toContain("Done: it fits on one page now.");
});
