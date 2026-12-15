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
  mustHave: ["Docker", "React", "JavaScript", "Svelte / Angular"],
  keywords: ["Git", "US stakeholders", "L3 support", "24x7 on-call", "P1/P2 incidents", "backend REST services"],
  niceToHave: ["Kubernetes", "Founding Engineer", "mentor junior engineers", "connected vehicles", "software development experience"],
  responsibilities: [],
};
/** "I know this: Docker": the exact name, as the e2e asks for it (an aria-label, never a hidden span's spacing). */
const knowButton = (term: string) => ({ name: `I know this: ${term}` });
const list = (name: string) => screen.getByRole("list", { name });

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
  it("each list is named by its heading, without the count", () => {
    renderTailoring();
    for (const name of ["You have", "Missing", "Nice to have", "Also mentioned (not scored)"]) expect(list(name)).toBeTruthy();
  });

  it.each([
    ["a Missing item", "Missing", "Docker"],
    ["a Nice-to-have item", "Nice to have", "Kubernetes"],
  ])("opens the dialog for %s", async (_, listName, term) => {
    renderTailoring();
    expect(screen.queryByRole("dialog")).toBeNull();
    await act(async () => {
      fireEvent.click(within(list(listName)).getByRole("button", knowButton(term)));
    });
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: `I know ${term}` })).toBeTruthy();
    expect(within(dialog).getByText("Only add skills you can answer interview questions about.")).toBeTruthy();
  });

  it("adding one shows it as Added by you; non-skills get no button", async () => {
    renderTailoring();
    expect(screen.getByRole("heading", { name: "Experience the job asks for" })).toBeTruthy();
    expect(screen.getByText("mentor junior engineers")).toBeTruthy();
    expect(screen.getByText(/software development experience/)).toBeTruthy();
    for (const duty of ["Founding Engineer", "mentor junior engineers", "connected vehicles", "software development experience", "US stakeholders", "L3 support", "24x7 on-call", "P1/P2 incidents", "backend REST services"]) {
      expect(screen.queryByRole("button", knowButton(duty)), duty).toBeNull();
    }
    await act(async () => {
      fireEvent.click(screen.getByRole("button", knowButton("Docker")));
    });
    const dialog = await screen.findByRole("dialog");
    await act(async () => {
      fireEvent.click(within(dialog).getByRole("button", { name: "Add Docker" }));
    });
    expect(await screen.findByRole("heading", { name: "Added by you" })).toBeTruthy();
    expect(screen.queryByRole("button", knowButton("Docker"))).toBeNull();
    // Familiar: "Mark as basic knowledge" is on by default.
    expect(screen.getByText("Docker (basic)")).toBeTruthy();
  });

  it("a term with alternatives asks which one; only that one is added", async () => {
    renderTailoring();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", knowButton("Svelte / Angular")));
    });
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("group", { name: "Which one do you know?" })).toBeTruthy();
    await act(async () => {
      fireEvent.click(within(dialog).getByRole("button", { name: "Add it" }));
    });
    expect(within(dialog).getByRole("alert").textContent).toContain("Pick the one you know");
    await act(async () => {
      fireEvent.click(within(dialog).getByRole("radio", { name: "Angular" }));
      fireEvent.click(within(dialog).getByRole("checkbox", { name: /Mark as basic knowledge/ }));
    });
    await act(async () => {
      fireEvent.click(within(dialog).getByRole("button", { name: "Add Angular" }));
    });
    expect(await screen.findByRole("heading", { name: "Added by you" })).toBeTruthy();
    expect(screen.getAllByText("Angular").length).toBeGreaterThan(0);
    expect(screen.queryByText(/Svelte \/ Angular \(basic\)|^Svelte$/)).toBeNull();
    // The JD term is met now, by Angular alone: no button left on it.
    expect(screen.queryByRole("button", knowButton("Svelte / Angular"))).toBeNull();
  });
});
