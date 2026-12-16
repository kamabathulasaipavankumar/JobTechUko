import { CONTACT_ITEMS } from "@jobtechuko/shared";
import type { TemplatePaper, TemplateSpec } from "../spec";

export const FIRST_STEP_PAPER: TemplatePaper = Object.freeze<TemplatePaper>({
  paper: "#ffffff", ink: "#0f172a", muted: "#475569", accent: "#0369a1", rule: "#cbd5e1",
});

export const FIRST_STEP_SPEC: TemplateSpec = Object.freeze<TemplateSpec>({
  id: "first-step",
  label: "First Step",
  description: "Education first with clear section markers.",
  paper: FIRST_STEP_PAPER,
  page: { paddingX: 36, paddingY: 32 },
  font: { body: 8.5, lineHeight: 1.42, meta: 8.5, family: "plus-jakarta-sans" },
  gap: { section: 10, entry: 4.5, line: 1.5 },
  header: { variant: "plain", nameSize: 19, headlineSize: 10, paddingBottom: 8, contact: "gap", align: "left", separator: "|", contactOrder: CONTACT_ITEMS },
  heading: { variant: "bar", size: 9, letterSpacing: 0.54, color: "accent", case: "upper", weight: 700 },
  skills: "lines",
  entry: { layout: "role-first", date: "right" },
  projects: { tech: "line", org: "title" },
  bullet: "•",
  dateFormat: "short",
});
