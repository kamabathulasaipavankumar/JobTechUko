// @vitest-environment happy-dom
import { type JobExtraction, ResumeSchema, sampleResume, type UserSkill } from "@jobtechuko/shared";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { KnowSkillDialog } from "./know-skill-dialog";

/**
 * "Start from a draft": template drafts for "What did you do with it?" only
 * fill the textarea; Add stays disabled until the [placeholder] is replaced,
 * and Skills only shows none.
 */

const resume = ResumeSchema.parse(sampleResume);
const project = resume.projects[0]!;
const extraction: JobExtraction = {
  isJobDescription: true,
  role: "Backend Developer",
  company: "Example Tech",
  seniority: "fresher",
  mustHave: ["Jest", "Kubernetes"],
  niceToHave: [],
  keywords: [],
  responsibilities: [],
};

afterEach(cleanup);

function open(onAdd = vi.fn<(skill: UserSkill, alsoBase: boolean) => void>()) {
  render(<KnowSkillDialog term="Jest" resume={resume} extraction={extraction} onClose={() => {}} onAdd={onAdd} />);
  return onAdd;
}

const where = () => screen.getByLabelText("Where did you use it?") as HTMLSelectElement;
const drafts = () => screen.queryAllByRole("button").filter((b) => /\[.+\]/.test(b.textContent ?? ""));
const addButton = () => screen.getByRole("button", { name: "Add Jest" });

describe("KnowSkillDialog drafts", () => {
  it("shows no drafts for Skills only", () => {
    open();
    expect(where().value).toBe("");
    expect(drafts()).toHaveLength(0);
  });

  it("offers 2-3 drafts for an entry, named by their text, and changes them with the level", () => {
    open();
    fireEvent.change(where(), { target: { value: `projects:${project.id}` } });
    const familiar = drafts().map((b) => b.textContent);
    expect(familiar.length).toBeGreaterThanOrEqual(2);
    expect(familiar.length).toBeLessThanOrEqual(3);
    expect(screen.getByRole("group", { name: /Start from a draft/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: familiar[0]! })).toBeTruthy();
    for (const t of familiar) expect(t).not.toMatch(/Kubernetes|\d/);

    fireEvent.click(screen.getByLabelText(/Working knowledge/));
    const working = drafts().map((b) => b.textContent);
    expect(working).not.toEqual(familiar);
  });

  it("fills the textarea with a draft and keeps Add disabled until the placeholder is replaced", () => {
    const onAdd = open();
    fireEvent.change(where(), { target: { value: `projects:${project.id}` } });
    const draft = drafts()[0]!;
    fireEvent.click(draft);

    const line = screen.getByLabelText("What did you do with it?") as HTMLTextAreaElement;
    expect(line.value).toBe(draft.textContent);
    expect(document.activeElement).toBe(line);
    expect(line.value.slice(line.selectionStart, line.selectionEnd)).toMatch(/^\[.+\]$/);
    expect((addButton() as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/with what you did to add it/)).toBeTruthy();

    fireEvent.change(line, { target: { value: line.value.replace(/\[[^\]]+\]/, "the event sign-up form") } });
    expect((addButton() as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(addButton());
    expect(onAdd).toHaveBeenCalledTimes(1);
    const skill = onAdd.mock.calls[0]![0];
    expect(skill.entry?.line).toContain("the event sign-up form");
    expect(skill.entry?.line).not.toMatch(/\[/);
  });

  it("asks before replacing the student's own words: Keep mine leaves them, Replace fills the draft", async () => {
    open();
    fireEvent.change(where(), { target: { value: `projects:${project.id}` } });
    const line = screen.getByLabelText("What did you do with it?") as HTMLTextAreaElement;
    fireEvent.change(line, { target: { value: "Wrote tests for the login form" } });
    const draft = drafts()[0]!;

    fireEvent.click(draft);
    expect(screen.getByRole("alertdialog", { name: "Replace what you wrote?" })).toBeTruthy();
    expect(line.value).toBe("Wrote tests for the login form");
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Replace what you wrote?" })));

    fireEvent.click(screen.getByRole("button", { name: "Keep mine" }));
    expect(screen.queryByRole("alertdialog", { name: "Replace what you wrote?" })).toBeNull();
    expect(line.value).toBe("Wrote tests for the login form");
    await waitFor(() => expect(document.activeElement).toBe(line));

    fireEvent.click(draft);
    fireEvent.click(screen.getByRole("button", { name: "Replace" }));
    expect(screen.queryByRole("alertdialog", { name: "Replace what you wrote?" })).toBeNull();
    expect(line.value).toBe(draft.textContent);
    expect(line.value.slice(line.selectionStart, line.selectionEnd)).toMatch(/^\[.+\]$/);
  });

  it("Escape keeps the original text and closes only the replacement prompt", async () => {
    open();
    fireEvent.change(where(), { target: { value: `projects:${project.id}` } });
    const line = screen.getByLabelText("What did you do with it?") as HTMLTextAreaElement;
    fireEvent.change(line, { target: { value: "My own words" } });
    fireEvent.click(drafts()[0]!);
    const prompt = await screen.findByRole("alertdialog", { name: "Replace what you wrote?" });
    fireEvent.keyDown(prompt, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(screen.getByRole("dialog", { name: "I know Jest" })).toBeTruthy();
    expect(line.value).toBe("My own words");
    await waitFor(() => expect(document.activeElement).toBe(line));
  });

  it("fills an empty box at once, and swaps one untouched draft for another without asking", () => {
    open();
    fireEvent.change(where(), { target: { value: `projects:${project.id}` } });
    const line = screen.getByLabelText("What did you do with it?") as HTMLTextAreaElement;
    const [first, second] = drafts();
    fireEvent.click(first!);
    expect(line.value).toBe(first!.textContent);
    fireEvent.click(second!);
    expect(screen.queryByRole("alertdialog", { name: "Replace what you wrote?" })).toBeNull();
    expect(line.value).toBe(second!.textContent);
  });
});
