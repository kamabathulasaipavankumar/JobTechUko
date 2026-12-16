import { CONTACT_ITEMS } from "@jobtechuko/shared";
import type { TemplatePaper, TemplateSpec } from "../spec";

export const PROFESSIONAL_PAPER: TemplatePaper = Object.freeze<TemplatePaper>({
  paper: "#ffffff", ink: "#0f172a", muted: "#475569", accent: "#1e3a8a", rule: "#cbd5e1",
});

export const PROFESSIONAL_SPEC: TemplateSpec = Object.freeze<TemplateSpec>({
  id: "professional",
  label: "Professional",
  description: "Experience first with serif headings.",
  paper: PROFESSIONAL_PAPER,
  page: { paddingX: 32, paddingY: 32 },
  font: { body: 8.5, lineHeight: 1.4, meta: 8.5, family: "source-serif-4" },
  gap: { section: 10, entry: 4.5, line: 1.5 },
  header: { variant: "rule", nameSize: 20, headlineSize: 10, paddingBottom: 8, contact: "separator", align: "left", separator: "·", contactOrder: CONTACT_ITEMS },
  heading: { variant: "plain", size: 11, letterSpacing: 0, color: "accent", case: "title", weight: 700 },
  titles: Object.freeze({"experience": "Professional Experience"}),
  skills: "lines",
  entry: { layout: "company-first", date: "right" },
  projects: { tech: "inline", org: "title" },
  bullet: "•",
  dateFormat: "short",
});
