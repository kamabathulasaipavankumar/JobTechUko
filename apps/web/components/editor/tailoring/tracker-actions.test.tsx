// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { TrackerActions } from "./tracker-actions";

const refresh = vi.fn();
const linkJob = vi.fn();
const markApplied = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/app/(app)/jobs/actions", () => ({ linkJob, markApplied }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const target = { id: "tracker", revision: 4, company: "Example", role: "Developer", copy_id: "previous" };

it("keeps the previous link until replacement is explicitly confirmed", async () => {
  linkJob.mockResolvedValue({ ok: true, id: target.id });
  render(<TrackerActions copy="new" tracker={{ linked: null, unavailable: false, pending: target }} />);
  const open = screen.getByRole("button", { name: "Replace linked copy" });
  fireEvent.click(open);
  await screen.findByRole("alertdialog", { name: "Replace linked copy?" });
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(linkJob).not.toHaveBeenCalled();
  fireEvent.click(open);
  fireEvent.click(await screen.findByRole("button", { name: "Replace link" }));
  await waitFor(() => expect(linkJob).toHaveBeenCalledWith({ id: "tracker", revision: 4 }, "new", true));
  expect(refresh).toHaveBeenCalledOnce();
});

it("retains an edited applied date on failure and retries only the tracker action", async () => {
  markApplied.mockResolvedValueOnce({ ok: false, error: "Try again" }).mockResolvedValueOnce({ ok: true, id: target.id });
  render(<TrackerActions copy="copy" tracker={{ linked: null, unavailable: false, pending: null }}
    job={{ id: "job", title: "Developer", company: "Example" }} />);
  fireEvent.click(screen.getByRole("button", { name: "Mark as applied" }));
  const date = await screen.findByLabelText("Applied date") as HTMLInputElement;
  fireEvent.change(date, { target: { value: "2026-01-02" } });
  fireEvent.submit(date.closest("form")!);
  await screen.findByText("Try again");
  expect(date.value).toBe("2026-01-02");
  fireEvent.submit(date.closest("form")!);
  await screen.findByText("Application saved.");
  expect(markApplied).toHaveBeenCalledTimes(2);
  expect(markApplied).toHaveBeenCalledWith("copy", null, "2026-01-02", { company: "", role: "" });
});
