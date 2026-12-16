import { CONTACT_ITEMS } from "@jobtechuko/shared";
import type { TemplatePaper, TemplateSpec } from "../spec";

export const SERIF_STANDARD_PAPER: TemplatePaper = Object.freeze<TemplatePaper>({
  paper: "#ffffff", ink: "#0f172a", muted: "#475569", accent: "#27272a", rule: "#cbd5e1",
});

export const SERIF_STANDARD_SPEC: TemplateSpec = Object.freeze<TemplateSpec>({
  id: "serif-standard",
  label: "Serif Standard",
  description: "Traditional serif with ruled headings.",
  paper: SERIF_STANDARD_PAPER,
  page: { paddingX: 36, paddingY: 32 },
  font: { body: 9.5, lineHeight: 1.30, meta: 9.5, family: "tinos" },
  gap: { section: 9, entry: 4.5, line: 1.5 },
  header: { variant: "rule", nameSize: 19, headlineSize: 10, paddingBottom: 8, contact: "separator", align: "center", separator: "|", contactOrder: CONTACT_ITEMS },
  heading: { variant: "rule", size: 10, letterSpacing: 0.54, color: "ink", case: "upper", weight: 700 },
  skills: "lines",
  entry: { layout: "company-first", date: "right" },
  projects: { tech: "line", org: "title" },
  bullet: "•",
  dateFormat: "short",
});
