// @vitest-environment happy-dom
import { ResumeSchema } from "@jobtechuko/shared";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import { BeforeAfter } from "./before-after";
import { ExampleTabs } from "./example-tabs";
import { LANDING_EXAMPLES } from "./examples";

afterEach(cleanup);

const LABEL_KEYS = new Set(["id", "category", "level", "type", "proficiency", "schemaVersion"]);

/** Facts an "after" states: whole skill and tech items, and every number or
 * named thing (acronym, tool, mixed case) after the first word of a text. */
function facts(value: unknown, key = ""): string[] {
  if (typeof value === "string") {
    if (key === "skills" || key === "techStack") return [value];
    return value.split(/\s+/).slice(1).map(word => word.replace(/^[("]+|[),.;:"]+$/g, "")).filter(word => /\d|[A-Z]/.test(word));
  }
  if (Array.isArray(value)) return value.flatMap(item => facts(item, key));
  if (value && typeof value === "object") {
    return Object.entries(value).flatMap(([k, v]) => (LABEL_KEYS.has(k) ? [] : facts(v, k)));
  }
  return [];
}

function text(value: unknown): string {
  return JSON.stringify(value).toLowerCase();
}

describe("landing before/after examples", () => {
  it.each(LANDING_EXAMPLES.map(example => [example.label, example] as const))(
    "%s: both sides are valid resumes, and after states only facts the before has", (_, example) => {
      ResumeSchema.parse(example.before);
      ResumeSchema.parse(example.after);
      const before = text(example.before);
      const missing = facts(example.after).filter(fact => !before.includes(fact.toLowerCase()));
      expect(missing).toEqual([]);
    });

  it("the facts check catches an added fact", () => {
    const example = LANDING_EXAMPLES[0]!;
    const after = { ...example.after, summary: "Shipped 77 Kubernetes services." };
    expect(facts(after).filter(fact => !text(example.before).includes(fact.toLowerCase()))).toEqual(["77", "Kubernetes"]);
  });

  it("the switching example carries no real contact details, links or dates", () => {
    const arjun = LANDING_EXAMPLES.find(example => example.id === "switching")!;
    for (const side of [arjun.before, arjun.after]) {
      expect(side.personal.email).toBe("arjun.rao@example.com");
      expect(side.personal.phone).toBe("+919000000000");
      expect(side.personal.links).toEqual([]);
      expect(text(side)).not.toMatch(/https?:|www\.|linkedin|github\.com|"dates"|\b(19|20)\d\d\b/);
    }
  });

  it("renders both examples with the real templates and the template switcher", () => {
    const html = renderToStaticMarkup(<BeforeAfter />);
    for (const needle of ["Ananya Iyer", "Arjun Rao", "Preview templates", "Classic", "Modern", "Compact",
      "Every detail comes from Arjun’s original.", 'role="tablist"']) expect(html).toContain(needle);
  });
});

describe("ExampleTabs", () => {
  it("shows one panel at a time; arrows, Home and End switch tabs", () => {
    render(<ExampleTabs label="Example resume" tabs={[
      { id: "a", label: "Fresher", panel: <p>Ananya</p> },
      { id: "b", label: "Switching jobs", panel: <p>Arjun</p> },
    ]} />);
    const [fresher, switching] = screen.getAllByRole("tab");
    expect(screen.getAllByRole("tabpanel")).toHaveLength(1);
    expect(screen.getByRole("tabpanel").textContent).toBe("Ananya");
    expect(switching!.getAttribute("tabindex")).toBe("-1");

    fireEvent.keyDown(fresher!, { key: "ArrowRight" });
    expect(switching!.getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(switching);
    const panel = screen.getByRole("tabpanel");
    expect(panel.getAttribute("aria-labelledby")).toBe(switching!.id);
    expect(panel.textContent).toBe("Arjun");

    fireEvent.keyDown(switching!, { key: "ArrowRight" });
    expect(fresher!.getAttribute("aria-selected")).toBe("true");
    fireEvent.keyDown(fresher!, { key: "End" });
    expect(switching!.getAttribute("aria-selected")).toBe("true");
    fireEvent.keyDown(switching!, { key: "Home" });
    expect(fresher!.getAttribute("aria-selected")).toBe("true");
    fireEvent.click(switching!);
    expect(screen.getByRole("tabpanel").textContent).toBe("Arjun");
  });
});
