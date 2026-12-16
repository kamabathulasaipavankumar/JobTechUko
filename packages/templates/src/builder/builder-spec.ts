import { CONTACT_ITEMS } from "@jobtechuko/shared";
import type { TemplatePaper, TemplateSpec } from "../spec";

export const BUILDER_PAPER: TemplatePaper = Object.freeze<TemplatePaper>({
  paper: "#ffffff", ink: "#0f172a", muted: "#475569", accent: "#0369a1", rule: "#cbd5e1",
});

export const BUILDER_SPEC: TemplateSpec = Object.freeze<TemplateSpec>({
  id: "builder",
  label: "Builder",
  description: "Company-led roles and project stacks.",
  paper: BUILDER_PAPER,
  page: { paddingX: 36, paddingY: 32 },
  font: { body: 9, lineHeight: 1.32, meta: 9, family: "lato" },
  gap: { section: 10, entry: 4.5, line: 1.5 },
  header: { variant: "plain", nameSize: 21, headlineSize: 10, paddingBottom: 8, contact: "separator", align: "left", separator: "·", contactOrder: CONTACT_ITEMS },
  heading: { variant: "rule", size: 11, letterSpacing: 0, color: "ink", case: "title", weight: 700 },
  titles: Object.freeze({"experience": "Professional Experience"}),
  skills: "inline",
  entry: { layout: "company-first", date: "right" },
  projects: { tech: "inline", org: "right" },
  bullet: "•",
  dateFormat: "short",
});
