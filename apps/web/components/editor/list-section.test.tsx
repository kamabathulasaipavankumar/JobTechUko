// @vitest-environment happy-dom
import { cleanup, fireEvent, render, within } from "@testing-library/react";
import { GraduationCapIcon } from "lucide-react";
import { renderToString } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { z } from "zod";
import { ListSection } from "./list-section";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it("hydrates saved rows with matching panel IDs and keeps focus after moving and deleting", () => {
  const ui = (
    <ListSection
      section="education"
      itemSchema={z.object({ id: z.string(), name: z.string() })}
      defaultItems={["Alpha", "Beta", "Gamma"].map(name => ({ id: name, name }))}
      newItem={() => ({ id: "new", name: "" })}
      summary={item => String(item.name)}
      noun="qualification"
      icon={GraduationCapIcon}
      emptyText="No entries"
      renderFields={() => <input />}
      onValidChange={vi.fn()}
      onValidityChange={vi.fn()}
    />
  );
  const container = document.body.appendChild(document.createElement("div"));
  container.innerHTML = renderToString(ui);
  const errors = vi.spyOn(console, "error");
  render(ui, { container, hydrate: true });
  expect(errors).not.toHaveBeenCalled();
  const button = (name: string) => within(container).getByRole("button", { name });
  fireEvent.click(button("Move Alpha down"));
  expect(document.activeElement).toBe(button("Move Alpha down"));
  fireEvent.click(button("Delete Alpha"));
  expect(document.activeElement).toBe(button("Gamma"));
  fireEvent.click(button("Gamma"));
  const id = button("Gamma").getAttribute("aria-controls")!;
  const panel = document.getElementById(id);
  expect(panel?.hidden).toBe(false);
  expect(document.getElementById(button("Beta").getAttribute("aria-controls")!)?.hidden).toBe(true);
  expect(panel?.closest("li")).toBe(button("Gamma").closest("li"));
});
