import { CONTACT_ITEMS } from "@jobtechuko/shared";
import type { TemplatePaper, TemplateSpec } from "../spec";

/** Frozen: see CLASSIC_PAPER and CLAUDE.md ("Production-only bugs"). */
export const MODERN_PAPER: TemplatePaper = Object.freeze<TemplatePaper>({
  paper: "#ffffff",
  ink: "#0f172a",
  muted: "#475569",
  accent: "#0369a1",
  rule: "#cbd5e1",
  band: "#0369a1",
  bandInk: "#ffffff",
});

/** Modern: full-width blue header band, section titles with an accent bar. */
export const MODERN_SPEC: TemplateSpec = Object.freeze<TemplateSpec>({
  id: "modern",
  label: "Modern",
  description: "A confident header band for tech and startup roles.",
  paper: MODERN_PAPER,
  page: { paddingX: 36, paddingY: 30 },
  font: { body: 8.5, lineHeight: 1.45, meta: 8.5, family: "plus-jakarta-sans" },
  gap: { section: 11, entry: 4.5, line: 1.5 },
  header: { variant: "band", nameSize: 19, headlineSize: 9.5, paddingBottom: 14, contact: "gap", align: "left", separator: "|", contactOrder: CONTACT_ITEMS },
  heading: { variant: "bar", size: 9, letterSpacing: 0.5, color: "ink", case: "upper", weight: 700 },
  skills: "lines",
  entry: { layout: "role-first", date: "right" },
  projects: { tech: "line", org: "title" },
  bullet: "•",
  dateFormat: "short",
});
