// @vitest-environment happy-dom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { parseEditorView } from "../sections";
import { WorkspaceBottomTabs, WorkspaceRail } from "./workspace-nav";

afterEach(cleanup);

it("has no Chat destination on the rail or the phone's bottom tabs (U02)", () => {
  render(
    <>
      <WorkspaceRail view="edit" onChange={() => {}} />
      <WorkspaceBottomTabs view="edit" onChange={() => {}} />
    </>,
  );
  const rail = within(screen.getByRole("tablist", { name: "Workspace mode" }));
  expect(rail.getAllByRole("tab").map((t) => t.getAttribute("aria-label"))).toEqual(["Analysis", "Tailoring", "Edit"]);
  const bottom = within(screen.getByRole("tablist", { name: "Workspace" }));
  expect(bottom.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Analysis", "Tailoring", "Edit", "Preview"]);
});

it("an old ?view=chat link opens Edit", () => {
  expect(parseEditorView("chat")).toBe("edit");
});
