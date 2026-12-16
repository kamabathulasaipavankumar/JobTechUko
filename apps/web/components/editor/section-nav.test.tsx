// @vitest-environment happy-dom
import { ResumeSchema, sampleResume } from "@jobtechuko/shared";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, it } from "vitest";
import { SectionNav } from "./section-nav";
import { editorOrder, moveSection } from "./sections";

afterEach(cleanup);

it("completes partial orders once, excludes Basics and refuses moves beyond either boundary", () => {
  const order = editorOrder(["skills", "summary", "skills"]);
  expect(order).toHaveLength(10);
  expect(order.slice(0, 3)).toEqual(["skills", "summary", "education"]);
  expect(order).not.toContain("personal");
  expect(moveSection(order, "skills", -1)).toEqual(order);
  expect(moveSection(order, "languages", order.length)).toEqual(order);
  const moved = moveSection(order, "languages", 0);
  expect(moved[0]).toBe("languages");
  expect(moveSection(moved, "languages", 9)).toEqual(order);
  expect(order[0]).toBe("skills");
});

function TestNav() {
  const resume = ResumeSchema.parse(sampleResume);
  const [order, setOrder] = useState(editorOrder([]));
  return (
    <SectionNav
      resume={resume}
      active="personal"
      order={order}
      invalid={new Set()}
      onSelect={() => {}}
      onReorder={setOrder}
    />
  );
}

it("keeps Basics fixed and announces keyboard button moves with focus on the moved control", async () => {
  render(<TestNav />);
  const nav = within(screen.getByRole("navigation"));
  expect(nav.queryByRole("button", { name: /Move / })).toBeNull();
  fireEvent.click(nav.getByRole("button", { name: "Reorder" }));
  expect(nav.queryByRole("button", { name: /Move Basics/ })).toBeNull();
  const up = nav.getByRole("button", { name: "Move Education up" });
  up.focus();
  // Native buttons dispatch a click with detail 0 on keyboard activation.
  fireEvent.click(up, { detail: 0 });
  expect(screen.getByRole("status").textContent).toContain("Education moved to position 1 of 10");
  expect(nav.getAllByRole("link")[1]!.textContent).toContain("Education");
  expect(up.getAttribute("aria-disabled")).toBe("true");
  fireEvent.click(up);
  await new Promise(requestAnimationFrame);
  expect(document.activeElement).toBe(up);
  fireEvent.click(nav.getByRole("button", { name: "Move Education down" }));
  expect(nav.getAllByRole("link")[1]!.textContent).toContain("Summary");
  fireEvent.click(nav.getByRole("button", { name: "Done" }));
  expect(nav.queryByRole("button", { name: /Move / })).toBeNull();
});
