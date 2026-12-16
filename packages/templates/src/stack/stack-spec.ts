import { CONTACT_ITEMS } from "@jobtechuko/shared";
import type { TemplatePaper, TemplateSpec } from "../spec";

export const STACK_PAPER: TemplatePaper = Object.freeze<TemplatePaper>({
  paper: "#ffffff", ink: "#0f172a", muted: "#475569", accent: "#1e3a8a", rule: "#cbd5e1",
});

export const STACK_SPEC: TemplateSpec = Object.freeze<TemplateSpec>({
  id: "stack",
  label: "Stack",
  description: "Technical skills and inline project tools.",
  paper: STACK_PAPER,
  page: { paddingX: 36, paddingY: 32 },
  font: { body: 8.5, lineHeight: 1.35, meta: 8.5, family: "inter" },
  gap: { section: 9, entry: 4.5, line: 1.5 },
  header: { variant: "rule", nameSize: 18, headlineSize: 10, paddingBottom: 8, contact: "separator", align: "left", separator: "|", contactOrder: CONTACT_ITEMS },
  heading: { variant: "bar", size: 9, letterSpacing: 0.54, color: "accent", case: "upper", weight: 700 },
  titles: Object.freeze({"skills": "Technical Skills"}),
  skills: "lines",
  entry: { layout: "role-first", date: "right" },
  projects: { tech: "inline", org: "right" },
  bullet: "•",
  dateFormat: "short",
});
