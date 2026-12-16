import { CONTACT_ITEMS } from "@jobtechuko/shared";
import type { TemplatePaper, TemplateSpec } from "../spec";

export const INTERN_READY_PAPER: TemplatePaper = Object.freeze<TemplatePaper>({
  paper: "#ffffff", ink: "#0f172a", muted: "#475569", accent: "#0f766e", rule: "#cbd5e1", band: "#0f766e", bandInk: "#ffffff",
});

export const INTERN_READY_SPEC: TemplateSpec = Object.freeze<TemplateSpec>({
  id: "intern-ready",
  label: "Intern Ready",
  description: "Centred banner and project highlights.",
  paper: INTERN_READY_PAPER,
  page: { paddingX: 36, paddingY: 32 },
  font: { body: 9, lineHeight: 1.32, meta: 9, family: "lato" },
  gap: { section: 9, entry: 4.5, line: 1.5 },
  header: { variant: "band", nameSize: 18, headlineSize: 10, paddingBottom: 12, contact: "separator", align: "center", separator: "|", contactOrder: CONTACT_ITEMS },
  heading: { variant: "plain", size: 11, letterSpacing: 0, color: "accent", case: "title", weight: 700 },
  skills: "list",
  entry: { layout: "role-first", date: "right" },
  projects: { tech: "inline", org: "right" },
  bullet: "•",
  dateFormat: "short",
});
