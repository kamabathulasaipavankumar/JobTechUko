import { CONTACT_ITEMS } from "@jobtechuko/shared";
import type { TemplatePaper, TemplateSpec } from "../spec";

// Object.freeze is load-bearing: as a plain object literal, the production
// minifier split CLASSIC_PAPER into separate variables (props read one by one)
// and then inlined getTemplatePaper() as a bare `CLASSIC_PAPER` reference to the
// removed object → "ReferenceError: CLASSIC_PAPER is not defined" in the browser
// only. A frozen object can't be split. See CLAUDE.md ("Production-only bugs").
export const CLASSIC_PAPER: TemplatePaper = Object.freeze<TemplatePaper>({
  paper: "#ffffff",
  ink: "#0f172a",
  muted: "#475569",
  accent: "#0369a1",
  rule: "#cbd5e1",
});

/** Classic: plain header with a rule, blue uppercase section titles underlined. */
export const CLASSIC_SPEC: TemplateSpec = Object.freeze<TemplateSpec>({
  id: "classic",
  label: "Classic",
  description: "Timeless and safe for every company.",
  paper: CLASSIC_PAPER,
  page: { paddingX: 36, paddingY: 33 },
  font: { body: 8.5, lineHeight: 1.45, meta: 8.5, family: "plus-jakarta-sans" },
  gap: { section: 10.5, entry: 4.5, line: 1.5 },
  header: { variant: "rule", nameSize: 16.5, headlineSize: 9, paddingBottom: 9, contact: "gap", align: "left", separator: "|", contactOrder: CONTACT_ITEMS },
  heading: { variant: "rule", size: 8.5, letterSpacing: 0.66, color: "accent", case: "upper", weight: 700 },
  skills: "lines",
  entry: { layout: "role-first", date: "right" },
  projects: { tech: "line", org: "title" },
  bullet: "•",
  dateFormat: "short",
});
