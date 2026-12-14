// @vitest-environment happy-dom
import { type JobExtraction, ResumeSchema, sampleResume } from "@jobtechuko/shared";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TailoringContext } from "@/lib/tailoring/context";

/**
 * "I know this" really opens its dialog inside the Tailoring mode (a click in
 * a DOM, not markup): the dialog once rendered only in the "Nothing to tailor
 * yet" branch, so the button did nothing on a real resume.
 */

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/app/(app)/resume/[id]/tailor/actions", () => ({ createTailoredResume: vi.fn() }));

const { BaseTailoring } = await import("./base-tailoring");
const { sessionKey } = await import("@/components/tailor/tailor-session");

const doc = ResumeSchema.parse(sampleResume);
const job = { id: "00000000-0000-4000-8000-000000000001", title: "Backend Developer", company: "Example Tech" };
const extraction: JobExtraction = {
  isJobDescription: true,
  role: "Backend Developer",
  company: "Example Tech",
  seniority: "fresher",
  mustHave: ["Docker", "React", "JavaScript"],
  keywords: ["Git", "US stakeholders"],
  niceToHave: ["Kubernetes"],
  responsibilities: [],
};
/** "I know this: Docker" (the term is in a visually hidden span). */
const knowButton = (term: string) => ({ name: new RegExp(`^I know this\\s*:\\s*${term}$`) });

const context: Extract<TailoringContext, { kind: "base" }> = { kind: "base", copies: [], initialJob: null, usage: null };

function renderTailoring() {
  return render(
    <BaseTailoring
      context={context}
      doc={doc}
      userId="user-1"
      resumeId="resume-1"
      flushAndWait={async () => true}
      onEdit={() => {}}
      onAddSkill={() => {}}
      onPreview={() => {}}
      onHighlight={() => {}}
      onShowInPreview={() => {}}
      onAddToBase={() => true}
    />,
  );
}

beforeEach(() => {
  window.sessionStorage.setItem(
    sessionKey("user-1", "resume-1"),
    JSON.stringify({
      v: 1,
      step: "match",
      input: { description: "", title: "", company: "" },
      match: { job, extraction, reused: true },
      proposals: null,
      accepted: [],
      declined: [],
      userSkills: [],
    }),
  );
});
afterEach(() => {
  cleanup();
  window.sessionStorage.clear();
});

describe("I know this", () => {
  it.each([
    ["a Missing item", "Docker"],
    ["a Nice-to-have item", "Kubernetes"],
  ])("opens the dialog for %s", async (_, term) => {
    renderTailoring();
    expect(screen.queryByRole("dialog")).toBeNull();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", knowButton(term)));
    });
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: `I know ${term}` })).toBeTruthy();
    expect(within(dialog).getByText("Only add skills you can answer interview questions about.")).toBeTruthy();
  });

  it("adding one shows it as Added by you; non-skills get no button", async () => {
    renderTailoring();
    expect(screen.queryByRole("button", knowButton("US stakeholders"))).toBeNull();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", knowButton("Docker")));
    });
    const dialog = await screen.findByRole("dialog");
    await act(async () => {
      fireEvent.click(within(dialog).getByRole("button", { name: "Add Docker" }));
    });
    expect(await screen.findByRole("heading", { name: "Added by you" })).toBeTruthy();
    expect(screen.queryByRole("button", knowButton("Docker"))).toBeNull();
  });
});
