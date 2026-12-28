// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Tracker } from "./tracker";
import { visibleJobs, type Row } from "./model";

const create = vi.fn();
vi.mock("./actions", () => ({ createJob: (...args: unknown[]) => create(...args) }));
afterEach(cleanup);
const row: Row = {
  role: "Developer", company: "Example", id: "one", status: "saved", location: "Pune",
  url: null, applied_on: null, follow_up_on: null, revision: 1, updated_at: "2026-02-02", work_mode: null,
};

it("counts searched jobs before filtering and sorts newest changes first", () => {
  const jobs = [row, { ...row, id: "two", status: "offer", updated_at: "2026-04-01" }];
  const result = visibleJobs(jobs, "pUNE", "offer");
  expect(result.counts).toMatchObject({ all: 2, offer: 1, saved: 1 });
  expect(result.rows.map(r => r.id)).toEqual(["two"]);
  expect(visibleJobs(jobs, "", "all").rows.map(r => r.id)).toEqual(["two", "one"]);
});

it("retains the form and submission ID through a failed save and allows source override", async () => {
  create.mockResolvedValueOnce({ ok: false, error: "Try again" }).mockResolvedValueOnce({ ok: true, row });
  render(<Tracker initial={[]} today="2026-12-01" />);
  fireEvent.click(screen.getByRole("button", { name: "Add job" }));
  const role = await screen.findByLabelText("Role");
  fireEvent.change(role, { target: { value: row.role } });
  fireEvent.change(screen.getByLabelText("Company"), { target: { value: row.company } });
  fireEvent.change(screen.getByLabelText("Posting link"), { target: { value: "http://in.indeed.com/jobs" } });
  const source = screen.getByRole("combobox", { name: "Source" }) as HTMLSelectElement;
  expect(source.value).toBe("indeed");
  fireEvent.change(source, { target: { value: "other" } });
  const form = role.closest("form")!;
  fireEvent.submit(form);
  await screen.findByText("Try again");
  expect((role as HTMLInputElement).value).toBe(row.role);
  fireEvent.submit(form);
  await waitFor(() => expect(create).toHaveBeenCalledTimes(2));
  expect(create.mock.calls[1]![0]).toBe(create.mock.calls[0]![0]);
  expect(create.mock.calls[1]![1]).toMatchObject({ role: row.role, company: row.company, source: "other" });
  await screen.findByRole("heading", { name: row.role });
});

it("shows draft flags and the same unlinked state after deletion as for a new job", async () => {
  const props = { today: "2026-12-01" };
  const linked = { ...row, copy_id: "copy", copy: { title: "Campus copy", email: "1", letter: "1" } };
  const view = render(<Tracker {...props} initial={[linked]} />);
  expect(screen.getByRole("link", { name: "Campus copy" }).getAttribute("href")).toBe("/resume/copy?view=tailoring");
  expect(screen.getByText("Email drafted")).toBeTruthy();
  expect(screen.getByText("Cover letter drafted")).toBeTruthy();
  view.unmount();
  render(<Tracker {...props} initial={[{ ...row, copy_id: null, copy: null }, { ...row, id: "new" }]} />);
  expect(screen.getAllByText("No resume linked")).toHaveLength(2);
  expect(screen.getAllByRole("button", { name: "Tailor to this job" })).toHaveLength(2);
  expect(screen.queryByRole("link", { name: "Campus copy" })).toBeNull();
});

it("prefills only the shared role and posting, leaving the company and save to the student", () => {
  const shared = { id: "share", role: "Design Intern", url: "https://www.naukri.com/jobs/123" };
  const calls = create.mock.calls.length;
  render(<Tracker initial={[]} today="2026-12-28" shared={shared} />);
  expect(screen.getByText("Shared from www.naukri.com")).toBeTruthy();
  expect((screen.getByLabelText("Posting link") as HTMLInputElement).value).toBe(shared.url);
  expect((screen.getByLabelText("Role") as HTMLInputElement).value).toBe(shared.role);
  expect((screen.getByLabelText("Company") as HTMLInputElement).value).toBe("");
  expect((screen.getByRole("combobox", { name: "Source" }) as HTMLSelectElement).value).toBe("naukri");
  expect(create.mock.calls).toHaveLength(calls);
});
