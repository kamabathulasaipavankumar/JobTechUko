// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { ORIGINAL_LAYOUT_SAMPLE, ResumeSchema, TEMPLATE_IDS, sampleResume } from "@jobtechuko/shared";
import { getTemplateSpec } from "@jobtechuko/templates";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { TemplatePicker } from "./template-picker";

// happy-dom has no document.fonts; the font itself isn't under test here.
const fonts = vi.hoisted(() => [] as string[]);
vi.mock("@/components/resume/resume-font", () => ({
  useResumeFont: (id: string) => {
    fonts.push(id);
    return { ready: true };
  },
}));

afterEach(cleanup);

it("offers all 15 templates once in one native radio group with synthetic thumbnails", () => {
  const change = vi.fn();
  const { container } = render(<TemplatePicker value="first-step" onChange={change} />);
  for (const name of ["Simple/ATS", "Tech", "Non-tech", "Fresher", "Experienced"]) {
    expect(within(screen.getByRole("group", { name })).getAllByRole("radio")).toHaveLength(3);
  }
  expect(TEMPLATE_IDS).toHaveLength(15);
  expect(new Set(screen.getAllByRole("radio").map(el => el.getAttribute("name"))).size).toBe(1);
  for (const id of TEMPLATE_IDS) {
    const radio = screen.getByRole("radio", { name: getTemplateSpec(id).label }) as HTMLInputElement;
    const description = document.getElementById(radio.getAttribute("aria-describedby")!);
    expect(description?.textContent?.trim().length).toBeGreaterThan(0);
    expect(radio.checked).toBe(id === "first-step");
    expect(radio.closest("label")?.querySelector("img")?.getAttribute("src")).toBe(`/templates/${id}.webp`);
  }
  expect(container.querySelector("article")).toBeNull();
  fireEvent.click(screen.getByRole("radio", { name: "Campus Serif" }));
  expect(change).toHaveBeenCalledWith("campus-serif");
});

it("says what each group puts first, so work-first presets are easy to find", () => {
  render(<TemplatePicker value="first-step" onChange={vi.fn()} />);
  const note = (name: string) => within(screen.getByRole("group", { name })).getByText(/^(Education|Skills|Work) first$/).textContent;
  expect(note("Fresher")).toBe("Education first");
  expect(note("Tech")).toBe("Skills first");
  for (const name of ["Simple/ATS", "Non-tech", "Experienced"]) expect(note(name)).toBe("Work first");
});

it("keeps all fifteen WebP thumbnails under 500 KB combined", () => {
  let total = 0;
  for (const id of TEMPLATE_IDS) {
    const image = readFileSync(`public/templates/${id}.webp`);
    expect(image.toString("ascii", 8, 12)).toBe("WEBP");
    total += image.length;
  }
  expect(total).toBeLessThan(500_000);
});

const imported = (() => {
  const base = ResumeSchema.parse(sampleResume);
  return { ...base, meta: { ...base.meta, templateId: "first-step" as const, style: { originalLayout: ORIGINAL_LAYOUT_SAMPLE } } };
})();

it('shows "Your original layout" first, in "From your PDF", with a live thumbnail of the resume', () => {
  const change = vi.fn();
  render(<TemplatePicker value="original" onChange={change} resume={imported} />);
  const groups = screen.getAllByRole("group").filter((el) => el.getAttribute("role") === "group");
  expect(groups[0]!.getAttribute("aria-label")).toBe("From your PDF");
  const original = within(groups[0]!).getByRole("radio", { name: "Your original layout" }) as HTMLInputElement;
  expect(original.checked).toBe(true);
  expect(screen.getAllByRole("radio")).toHaveLength(16);
  // The thumbnail is the student's own resume, in the detected font, hidden from assistive tech.
  const thumb = original.closest("label")!.querySelector("article");
  expect(thumb?.textContent).toContain(imported.personal.fullName);
  expect(thumb?.getAttribute("data-font")).toBe("tinos");
  expect(thumb?.closest("[aria-hidden]")).not.toBeNull();
  expect(fonts).toContain("tinos");

  fireEvent.click(screen.getByRole("radio", { name: "Classic" }));
  expect(change).toHaveBeenCalledWith("classic");
});

it("offers no original layout without a detected profile", () => {
  render(<TemplatePicker value="first-step" onChange={vi.fn()} resume={ResumeSchema.parse(sampleResume)} />);
  expect(screen.queryByRole("group", { name: "From your PDF" })).toBeNull();
  expect(screen.queryByRole("radio", { name: "Your original layout" })).toBeNull();
});
