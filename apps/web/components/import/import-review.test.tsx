// @vitest-environment happy-dom
import { ORIGINAL_LAYOUT_SAMPLE, ResumeSchema, sampleResume, type ImportResult } from "@jobtechuko/shared";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ImportReview } from "./import-review";
import { ImportFlow } from "./import-flow";

const create = vi.hoisted(() => vi.fn<(input: unknown) => Promise<undefined>>(async () => undefined));
vi.mock("@/app/(app)/resume/import/actions", () => ({ createImportedResume: create }));
// These flows use the editor shell, not the eleven independent form trees.
vi.mock("@/components/editor/section-forms/section-forms", () => ({
  SectionForms: () => null,
  useSectionHandlers: () => ({}),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
// happy-dom has no document.fonts.
vi.mock("@/components/resume/resume-font", () => ({ useResumeFont: () => ({ ready: true }) }));

afterEach(() => {
  cleanup();
  create.mockClear();
});

const base = ResumeSchema.parse(sampleResume);
const withProfile: ImportResult = {
  resume: { ...base, meta: { ...base.meta, templateId: "first-step", style: { originalLayout: ORIGINAL_LAYOUT_SAMPLE } } },
  warnings: [],
  dropped: 0,
};

const radio = (name: string) => screen.getByRole("radio", { name }) as HTMLInputElement;

it('says the layout was detected, selects "Your original layout" and creates the resume with it', async () => {
  render(<ImportReview result={withProfile} onDone={vi.fn()} onRestore={vi.fn()} />);
  expect(screen.getByText("Your original layout was detected")).toBeTruthy();
  expect(radio("Your original layout").checked).toBe(true);
  // The preview shows the detected layout: Title Case renamed headings, centred name.
  expect(screen.getAllByText("Technical Skills").length).toBeGreaterThan(0);

  fireEvent.click(radio("Classic"));
  expect(radio("Classic").checked).toBe(true);
  fireEvent.click(radio("Your original layout"));
  fireEvent.click(screen.getByRole("button", { name: /create resume/i }));
  await waitFor(() => expect(create).toHaveBeenCalledOnce());
  expect(create.mock.calls[0]![0]).toMatchObject({ template: "original" });
}, 30_000);

it("explains in plain words why a two-column PDF has no original layout", () => {
  render(
    <ImportReview
      result={{ resume: { ...base, meta: { ...base.meta, templateId: "first-step" } }, layoutSkipReason: "two_column", warnings: [], dropped: 0 }}
      onDone={vi.fn()}
      onRestore={vi.fn()}
    />,
  );
  expect(screen.getByText("Original layout not available")).toBeTruthy();
  expect(screen.getByText(/uses two columns/)).toBeTruthy();
  expect(screen.queryByRole("radio", { name: "Your original layout" })).toBeNull();
  expect(radio("First Step").checked).toBe(true);
}, 30_000);

it("says nothing about layouts for pasted text", () => {
  render(<ImportReview result={{ resume: base, warnings: [], dropped: 0 }} onDone={vi.fn()} onRestore={vi.fn()} />);
  expect(screen.queryByText(/original layout/i)).toBeNull();
}, 30_000);

it("resets a discarded review to upload even when navigation retains the import page", async () => {
  const key = "resumora:import:v1:student";
  sessionStorage.setItem(key, JSON.stringify({ result: withProfile }));
  try {
    render(<ImportFlow userId="student" usage={null} initialSource="upload" />);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    fireEvent.click(await screen.findByRole("button", { name: "Discard" }));
    expect(sessionStorage.getItem(key)).toBeNull();
    expect(screen.queryByRole("heading", { name: "Import your resume" })).toBeTruthy();
    expect(create).not.toHaveBeenCalled();
  } finally {
    sessionStorage.removeItem(key);
  }
});
