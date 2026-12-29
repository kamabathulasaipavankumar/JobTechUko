// @vitest-environment happy-dom
import { ResumeSchema, sampleResume, type JobExtraction } from "@jobtechuko/shared";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { TailoringContext } from "@/lib/tailoring/context";

/**
 * Bug (Phase 4): "Next: draft an application email" on the tailored-save
 * toast did nothing when clicked on the new copy's Edit view: it pushed the
 * same page with ?view=tailoring, which never reaches the editor (its view is
 * client state). Now the real toast's action asks the open editor, which
 * switches to Tailoring and focuses the Application email heading.
 */

const router = { push: vi.fn(), refresh: vi.fn(), replace: vi.fn(), prefetch: vi.fn() };
// These flows use the editor shell, not the eleven independent form trees.
vi.mock("@/components/editor/section-forms/section-forms", () => ({
  SectionForms: () => null,
  useSectionHandlers: () => ({}),
}));
// Keep the real workspace navigation, Tailoring panel, email card and Sonner.
vi.mock("./resume-preview-pane", () => ({ ResumePreviewPane: () => null }));
vi.mock("./analysis/analysis-mode", () => ({ AnalysisMode: () => null }));
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => "/resume/x", useSearchParams: () => new URLSearchParams() }));
vi.mock("@/app/(app)/resume/[id]/actions", () => ({ saveResumeData: vi.fn(), savePageBreaks: vi.fn(), renameResumeTitle: vi.fn() }));
vi.mock("@/app/(app)/resume/[id]/cover-letter-actions", () => ({ saveCoverLetter: vi.fn(), deleteCoverLetter: vi.fn(), readCoverLetter: vi.fn() }));
vi.mock("@/app/(app)/resume/[id]/email-actions", () => ({
  saveApplicationEmail: vi.fn(),
  deleteApplicationEmail: vi.fn(),
  readApplicationEmail: vi.fn(),
}));
vi.mock("@/app/(app)/resume/[id]/tailor/actions", () => ({ createTailoredResume: vi.fn() }));
vi.mock("@/app/(app)/feedback-actions", () => ({ submitFeedback: vi.fn() }));

const { Toaster } = await import("@/components/ui/sonner");
const { ResumeEditor } = await import("./resume-editor");
const { showTailoredSaved, NEXT_EMAIL } = await import("@/components/tailor/tailored-saved-toast");
const { toast } = await import("sonner");
/** The newest toast's action (sonner keeps toasts in a global store between tests). */
const nextAction = () => screen.getAllByRole("button", { name: NEXT_EMAIL }).at(-1)!;

const COPY = "7d3f5a8e-1c2b-4f6a-9e8d-0a1b2c3d4e5f";
const doc = ResumeSchema.parse(sampleResume);
const extraction: JobExtraction = {
  isJobDescription: true,
  role: "Backend Developer",
  company: "Example Tech",
  seniority: "fresher",
  mustHave: ["Git"],
  niceToHave: [],
  responsibilities: [],
  keywords: [],
};
const copyContext: Extract<TailoringContext, { kind: "copy" }> = {
  kind: "copy",
  job: { job: { id: "00000000-0000-4000-8000-000000000001", title: "Backend Developer", company: "Example Tech" }, extraction },
  tailoring: null,
  base: null,
  email: {
    draft: null,
    updatedAt: "2026-12-17T09:00:00.000Z",
    jobAvailable: true,
    candidates: [],
    prefill: null,
    company: "Example Tech",
    feeWarning: null,
    usage: { used: 0, limit: 5, credits: 0, nextReset: "2027-01-01" },
  },
};

beforeAll(() => {
  // happy-dom lacks these browser APIs the workspace uses.
  window.matchMedia ??= ((query: string) =>
    ({ matches: query.includes("min-width"), media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false }) as MediaQueryList);
  if (!document.fonts) {
    Object.defineProperty(document, "fonts", {
      value: { ready: Promise.resolve(), load: async () => [], check: () => true, add() {}, addEventListener() {}, removeEventListener() {} },
      configurable: true,
    });
  }
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});
beforeEach(() => {
  // Sonner schedules removal after the exit animation, even across unmount.
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
});

async function showToast() {
  await act(async () => {
    showTailoredSaved(COPY, router.push);
    // Flush Sonner's deferred insertion without advancing the toast duration.
    await vi.advanceTimersByTimeAsync(0);
  });
}

afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
  toast.dismiss();
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe("Next: draft an application email (the tailored-save toast)", () => {
  it("from the copy's Edit view: shows Tailoring and focuses the Application email heading, without navigating", async () => {
    render(
      <>
        <Toaster />
        <ResumeEditor id={COPY} userId="user-1" title="Copy" initialData={doc} initialSection="personal" nextReset="2027-01-01" tailoring={copyContext} />
      </>,
    );
    const tailoringPanel = document.getElementById("workspace-panel-tailoring")!;
    expect(tailoringPanel.hidden).toBe(true); // Edit is showing

    await showToast();
    const action = nextAction();
    await act(async () => {
      fireEvent.click(action);
    });

    expect(tailoringPanel.hidden).toBe(false);
    // The rail (md+) and the bottom tabs (phones) both say Tailoring.
    for (const tab of screen.getAllByRole("tab", { name: "Tailoring" })) expect(tab.getAttribute("aria-selected")).toBe("true");
    const heading = screen.getByRole("heading", { level: 2, name: "Application email" });
    expect(document.activeElement).toBe(heading);
    expect(new URLSearchParams(window.location.search).get("view")).toBe("tailoring");
    expect(router.push).not.toHaveBeenCalled();
  });

  it("keeps an early toast click and focuses the same heading before and after a slow draft read", async () => {
    // The URL has committed, but the copy's streamed editor has no listener yet.
    window.history.replaceState(null, "", `/resume/${COPY}`);
    const { rerender } = render(<Toaster />);
    await showToast();
    fireEvent.click(nextAction());
    expect(router.push).not.toHaveBeenCalled();
    let finish!: () => void;
    const drafts = new Promise<{ draft: null; letter: null }>(resolve => {
      finish = () => resolve({ draft: null, letter: null });
    });
    await act(async () => rerender(<>
      <Toaster />
      <ResumeEditor id={COPY} userId="user-1" title="Copy" initialData={doc} initialSection="personal"
        nextReset="2027-01-01" tailoring={{ ...copyContext, drafts }} />
    </>));
    const heading = screen.getByRole("heading", { level: 2, name: "Application email" });
    expect(document.activeElement).toBe(heading);
    expect(screen.getByText("Loading application drafts…")).toBeTruthy();
    await act(async () => { finish(); await drafts; });
    expect(screen.queryByText("Loading application drafts…")).toBeNull();
    expect(screen.getByRole("button", { name: "Collapse application email" })).toBeTruthy();
    expect(document.activeElement).toBe(heading);
  });

  it("when that copy isn't open (another page), it navigates to the copy's card", async () => {
    render(<Toaster />);
    await showToast();
    await act(async () => {
      fireEvent.click(nextAction());
    });
    expect(router.push).toHaveBeenCalledWith(`/resume/${COPY}?view=tailoring#application-drafts`);
  });

  it("lays the action out under the message (own row, 44px on phones) and starts toasts below the app header", async () => {
    render(<Toaster />);
    await showToast();
    const action = nextAction();
    expect(action.className).toContain("basis-full!");
    expect(action.className).toContain("h-11!");
    expect(action.closest("[data-sonner-toast]")!.className).toContain("flex-wrap!");
    const list = document.querySelector<HTMLElement>("[data-sonner-toaster]")!;
    expect(list.style.getPropertyValue("--offset-top")).toBe("4.75rem");
    expect(list.style.getPropertyValue("--mobile-offset-top")).toBe("4.75rem");
  });
});
