import { CONTACT_ITEMS } from "@jobtechuko/shared";
import type { TemplatePaper, TemplateSpec } from "../spec";

export const PLAIN_PAPER: TemplatePaper = Object.freeze<TemplatePaper>({
  paper: "#ffffff", ink: "#0f172a", muted: "#475569", accent: "#27272a", rule: "#cbd5e1",
});

export const PLAIN_SPEC: TemplateSpec = Object.freeze<TemplateSpec>({
  id: "plain",
  label: "Plain",
  description: "Simple left-aligned headings with no rules.",
  paper: PLAIN_PAPER,
  page: { paddingX: 36, paddingY: 32 },
  font: { body: 9, lineHeight: 1.32, meta: 9, family: "arimo" },
  gap: { section: 10, entry: 4.5, line: 1.5 },
  header: { variant: "plain", nameSize: 16, headlineSize: 10, paddingBottom: 8, contact: "gap", align: "left", separator: "|", contactOrder: CONTACT_ITEMS },
  heading: { variant: "plain", size: 9, letterSpacing: 0.54, color: "ink", case: "upper", weight: 700 },
  skills: "lines",
  entry: { layout: "role-first", date: "right" },
  projects: { tech: "line", org: "title" },
  bullet: "•",
  dateFormat: "short",
});
