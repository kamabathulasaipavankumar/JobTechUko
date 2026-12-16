// @vitest-environment happy-dom
import { ResumeSchema, sampleResume, type Resume, type ResumeLayout } from "@jobtechuko/shared";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AdvancedLayout, type LayoutChange } from "./advanced-layout";

/** "Advanced layout": folded by default, shows the template's own choices, and reports one option per change. */

const base = ResumeSchema.parse(sampleResume);
const withLayout = (layout?: ResumeLayout): Resume => ({ ...base, meta: { ...base.meta, templateId: "classic", style: layout ? { layout } : undefined } });

afterEach(cleanup);

function open(resume = withLayout()) {
  const onChange = vi.fn() as unknown as LayoutChange & ReturnType<typeof vi.fn>;
  render(<AdvancedLayout resume={resume} onChange={onChange} />);
  const toggle = screen.getByRole("button", { name: "Advanced layout" });
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  fireEvent.click(toggle);
  expect(toggle.getAttribute("aria-expanded")).toBe("true");
  return onChange as unknown as ReturnType<typeof vi.fn>;
}

const radio = (group: string, name: string) =>
  within(screen.getByRole("group", { name: group })).getByRole("radio", { name }) as HTMLInputElement;

describe("AdvancedLayout", () => {
  it("shows the template's own choices until the student picks another", () => {
    open();
    expect(radio("Between contact details", "Space").checked).toBe(true);
    expect(radio("Letters", "UPPERCASE").checked).toBe(true);
    expect(radio("Line under each title", "On").checked).toBe(true);
    expect(radio("Experience", "Role first").checked).toBe(true);
    expect(radio("Dates", "Right-aligned").checked).toBe(true);
    expect(radio("Skills", "Labelled rows").checked).toBe(true);
  });

  it("reports one option per change", () => {
    const onChange = open();
    fireEvent.click(radio("Experience", "Company first"));
    expect(onChange).toHaveBeenLastCalledWith("entryLayout", "company-first");
    fireEvent.click(radio("Line under each title", "Off"));
    expect(onChange).toHaveBeenLastCalledWith("headingRule", false);
    fireEvent.click(radio("Between contact details", "· Dot"));
    expect(onChange).toHaveBeenLastCalledWith("contactSeparator", "dot");
    fireEvent.click(radio("Skills", "One list"));
    expect(onChange).toHaveBeenLastCalledWith("skillsLayout", "list");
  });

  it("moves contact details with 44px buttons; the ends can't move further", () => {
    const onChange = open();
    expect((screen.getByRole("button", { name: "Move Email up" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Move Links down" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Move Links up" }));
    expect(onChange).toHaveBeenLastCalledWith("contactOrder", ["email", "phone", "links", "location"]);
    expect(screen.getByText("Links moved to position 3 of 4.")).toBeTruthy();
  });

  it("renames a section only with a valid title; empty brings the standard one back", () => {
    const onChange = open();
    const skills = screen.getByRole("textbox", { name: "Title for Skills" });
    fireEvent.change(skills, { target: { value: "[Skills]" } });
    expect(screen.getByRole("alert").textContent).toMatch(/brackets/);
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.change(skills, { target: { value: "Technical Skills " } });
    expect(onChange).toHaveBeenLastCalledWith("sectionTitles", { skills: "Technical Skills" });
    // What is being typed is kept (the trailing space isn't wiped by the trimmed save).
    expect((skills as HTMLInputElement).value).toBe("Technical Skills ");
    cleanup();
    const again = open(withLayout({ sectionTitles: { skills: "Technical Skills" } }));
    const field = screen.getByRole("textbox", { name: "Title for Skills" });
    expect((field as HTMLInputElement).value).toBe("Technical Skills");
    fireEvent.change(field, { target: { value: "" } });
    expect(again).toHaveBeenLastCalledWith("sectionTitles", undefined);
  });
});
