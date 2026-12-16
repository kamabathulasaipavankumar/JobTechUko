import { CONTACT_ITEMS } from "@jobtechuko/shared";
import type { TemplatePaper, TemplateSpec } from "../spec";

export const GRADUATE_PAPER: TemplatePaper = Object.freeze<TemplatePaper>({
  paper: "#ffffff", ink: "#0f172a", muted: "#475569", accent: "#1e3a8a", rule: "#cbd5e1",
});

export const GRADUATE_SPEC: TemplateSpec = Object.freeze<TemplateSpec>({
  id: "graduate",
  label: "Graduate",
  description: "Centred serif name and inline dates.",
  paper: GRADUATE_PAPER,
  page: { paddingX: 36, paddingY: 32 },
  font: { body: 9.5, lineHeight: 1.32, meta: 9.5, family: "tinos" },
  gap: { section: 10, entry: 4.5, line: 1.5 },
  header: { variant: "plain", nameSize: 22, headlineSize: 10, paddingBottom: 8, contact: "separator", align: "center", separator: "·", contactOrder: CONTACT_ITEMS },
  heading: { variant: "plain", size: 12, letterSpacing: 0, color: "ink", case: "title", weight: 700 },
  skills: "list",
  entry: { layout: "role-first", date: "inline" },
  projects: { tech: "line", org: "title" },
  bullet: "•",
  dateFormat: "short",
});
