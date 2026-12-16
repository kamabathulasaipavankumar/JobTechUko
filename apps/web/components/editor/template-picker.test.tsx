// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { TEMPLATE_IDS } from "@jobtechuko/shared";
import { getTemplateSpec } from "@jobtechuko/templates";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { TemplatePicker } from "./template-picker";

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

it("keeps all fifteen WebP thumbnails under 500 KB combined", () => {
  let total = 0;
  for (const id of TEMPLATE_IDS) {
    const image = readFileSync(`public/templates/${id}.webp`);
    expect(image.toString("ascii", 8, 12)).toBe("WEBP");
    total += image.length;
  }
  expect(total).toBeLessThan(500_000);
});
