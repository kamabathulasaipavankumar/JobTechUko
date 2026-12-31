// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ExperienceSchema, ExperienceTypeSchema } from "@jobtechuko/shared";
import { afterEach, expect, it, vi } from "vitest";
import { friendlyZodError } from "@/components/forms/zod-errors";
import { ExperienceForm } from "./experience-form";

afterEach(cleanup);

const typeSelect = () => screen.getByLabelText<HTMLSelectElement>("Type of work");

it("adds a role with no type chosen: the student picks Full-time, Internship or another", async () => {
  render(<ExperienceForm defaultItems={[]} onValidChange={vi.fn()} onValidityChange={vi.fn()} />);
  fireEvent.click(screen.getByRole("button", { name: "Add experience" }));
  const select = typeSelect();
  expect(select.value).toBe("");
  expect(select.getAttribute("aria-required")).toBe("true");
  expect([...select.options].map((o) => o.text)).toEqual([
    "Choose…", "Full-time", "Part-time", "Internship", "Freelance", "Apprenticeship", "Volunteer",
  ]);
  // Every schema type is offered, and nothing else.
  expect([...select.options].slice(1).map((o) => o.value).sort()).toEqual([...ExperienceTypeSchema.options].sort());
  // Focus lands on the choice first, so leaving it empty shows its error on blur.
  await vi.waitFor(() => expect(document.activeElement).toBe(select));
});

// A saved role keeping its type (e.g. Internship) is checked in e2e (switchers.spec.ts): happy-dom
// doesn't apply react-hook-form's default value to a <select>.

it("asks for a choice when no type is picked, in plain words", () => {
  const result = ExperienceSchema.safeParse({ id: "e1", role: "Developer", organization: "Example Labs" }, { error: friendlyZodError });
  expect(result.success).toBe(false);
  expect(result.error!.issues.find((i) => i.path[0] === "type")?.message).toBe("Choose an option");
  const wrong = ExperienceSchema.safeParse({ id: "e1", type: "contract", role: "Developer", organization: "Example Labs" }, { error: friendlyZodError });
  expect(wrong.error!.issues[0]!.message).toBe("Choose a valid option");
});
