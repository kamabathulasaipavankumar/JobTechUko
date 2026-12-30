// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { AlertDialogTitle, AppDialog, AppDialogBody, AppDialogFooter, AppDialogHeader, DialogTitle } from "./app-dialog";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it("keeps actions outside the scrolling body and locks dismissal while busy", async () => {
  const change = vi.fn();
  const view = (busy: boolean) => (
    <AppDialog open onOpenChange={change} busy={busy}>
      <AppDialogHeader>
        <DialogTitle>Review changes</DialogTitle>
      </AppDialogHeader>
      <AppDialogBody>Summary</AppDialogBody>
      <AppDialogFooter>
        <button>Save</button>
      </AppDialogFooter>
    </AppDialog>
  );
  const { rerender } = render(view(true));
  const dialog = await screen.findByRole("dialog", { name: "Review changes" });
  expect(screen.getByText("Save").closest("[data-dialog-body]")).toBeNull();
  expect(screen.queryByLabelText("Close dialog")).toBeNull();
  fireEvent.keyDown(dialog, { key: "Escape" });
  expect(change).not.toHaveBeenCalled();
  rerender(view(false));
  fireEvent.keyDown(dialog, { key: "Escape" });
  await waitFor(() => expect(change).toHaveBeenCalledWith(false));
});

it.each([false, true])("starts on the title before any links or inputs (alert=%s)", async alert => {
  const Title = alert ? AlertDialogTitle : DialogTitle;
  render(
    <AppDialog open alert={alert} onOpenChange={vi.fn()}>
      <AppDialogHeader><Title>Review first</Title></AppDialogHeader>
      <AppDialogBody><a href="/privacy">Privacy Policy</a><input /></AppDialogBody>
    </AppDialog>,
  );
  const title = await screen.findByText("Review first");
  expect(title.tabIndex).toBe(-1);
  await waitFor(() => expect(document.activeElement).toBe(title));
});

it.each([true, false])("chooses typing dialog focus for coarse pointer=%s", async coarse => {
  const matchMedia = window.matchMedia.bind(window);
  vi.spyOn(window, "matchMedia").mockImplementation(query => {
    const media = matchMedia(query);
    if (query === "(pointer: coarse)") Object.defineProperty(media, "matches", { value: coarse });
    return media;
  });
  render(
    <AppDialog open focusField onOpenChange={vi.fn()}>
      <AppDialogHeader><DialogTitle>Add job</DialogTitle></AppDialogHeader>
      <AppDialogBody><input aria-label="Role" /><input aria-label="Company" /></AppDialogBody>
    </AppDialog>,
  );
  const target = coarse ? await screen.findByText("Add job") : await screen.findByLabelText("Role");
  await waitFor(() => expect(document.activeElement).toBe(target));
});
