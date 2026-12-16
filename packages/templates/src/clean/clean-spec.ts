import { CONTACT_ITEMS } from "@jobtechuko/shared";
import type { TemplatePaper, TemplateSpec } from "../spec";

export const CLEAN_PAPER: TemplatePaper = Object.freeze<TemplatePaper>({
  paper: "#ffffff", ink: "#0f172a", muted: "#475569", accent: "#0f766e", rule: "#cbd5e1",
});

export const CLEAN_SPEC: TemplateSpec = Object.freeze<TemplateSpec>({
  id: "clean",
  label: "Clean",
  description: "Centred contact details and open spacing.",
  paper: CLEAN_PAPER,
  page: { paddingX: 36, paddingY: 32 },
  font: { body: 8.5, lineHeight: 1.42, meta: 8.5, family: "inter" },
  gap: { section: 11, entry: 4.5, line: 1.5 },
  header: { variant: "plain", nameSize: 20, headlineSize: 10, paddingBottom: 8, contact: "separator", align: "center", separator: "·", contactOrder: CONTACT_ITEMS },
  heading: { variant: "plain", size: 11, letterSpacing: 0, color: "accent", case: "title", weight: 600 },
  skills: "list",
  entry: { layout: "role-first", date: "inline" },
  projects: { tech: "inline", org: "title" },
  bullet: "•",
  dateFormat: "short",
});
