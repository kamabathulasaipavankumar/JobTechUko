import { CONTACT_ITEMS } from "@jobtechuko/shared";
import type { TemplatePaper, TemplateSpec } from "../spec";

export const COMMERCE_PAPER: TemplatePaper = Object.freeze<TemplatePaper>({
  paper: "#ffffff", ink: "#0f172a", muted: "#475569", accent: "#166534", rule: "#cbd5e1",
});

export const COMMERCE_SPEC: TemplateSpec = Object.freeze<TemplateSpec>({
  id: "commerce",
  label: "Commerce",
  description: "Centred business header and employer-led entries.",
  paper: COMMERCE_PAPER,
  page: { paddingX: 36, paddingY: 32 },
  font: { body: 9.5, lineHeight: 1.30, meta: 9.5, family: "carlito" },
  gap: { section: 9, entry: 4.5, line: 1.5 },
  header: { variant: "rule", nameSize: 18, headlineSize: 10, paddingBottom: 8, contact: "separator", align: "center", separator: "·", contactOrder: CONTACT_ITEMS },
  heading: { variant: "plain", size: 10, letterSpacing: 0.54, color: "accent", case: "upper", weight: 700 },
  titles: Object.freeze({"skills": "Core Skills"}),
  skills: "lines",
  entry: { layout: "company-first", date: "right" },
  projects: { tech: "line", org: "title" },
  bullet: "•",
  dateFormat: "short",
});
