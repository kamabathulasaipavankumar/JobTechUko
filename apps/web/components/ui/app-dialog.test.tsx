// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { AppDialog, AppDialogBody, AppDialogFooter, AppDialogHeader, DialogTitle } from "./app-dialog";

afterEach(cleanup);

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
