// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

/**
 * The empty dashboard's two starts are named by their label alone, with the
 * line under it as the description. The description once sat inside the
 * button's name ("First resume Student or fresher: …"), so every e2e test that
 * looked the button up by name timed out on an empty account.
 */

const createResume = vi.fn(async (..._args: unknown[]) => ({ ok: true }));
vi.mock("./actions", () => ({ createResume: (...args: unknown[]) => createResume(...args), duplicateResume: vi.fn() }));

const { StartChoices } = await import("./new-resume-button");

afterEach(cleanup);

describe("StartChoices", () => {
  it("names each start by its label and describes it with the line under it", () => {
    render(<StartChoices />);
    const group = screen.getByRole("group", { name: "Start a resume" });
    const first = within(group).getByRole("button", { name: "First resume" });
    const experienced = within(group).getByRole("button", { name: "I have work experience" });
    expect(first.getAttribute("data-start")).toBe("first");
    expect(experienced.getAttribute("data-start")).toBe("experienced");
    const description = (button: HTMLElement) => document.getElementById(button.getAttribute("aria-describedby") ?? "")?.textContent;
    expect(description(first)).toBe("Student or fresher: education and projects first");
    expect(description(experienced)).toBe("Your experience first, with a summary at the top");
  });

  it("creates the resume in the chosen start", () => {
    render(<StartChoices />);
    fireEvent.click(screen.getByRole("button", { name: "I have work experience" }));
    expect(createResume).toHaveBeenCalledWith(undefined, "experienced");
  });
});
