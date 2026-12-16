import { CONTACT_ITEMS } from "@jobtechuko/shared";
import type { TemplatePaper, TemplateSpec } from "../spec";

/** Frozen: see CLASSIC_PAPER and CLAUDE.md ("Production-only bugs"). */
export const COMPACT_PAPER: TemplatePaper = Object.freeze<TemplatePaper>({
  paper: "#ffffff",
  ink: "#0f172a",
  muted: "#475569",
  accent: "#0369a1",
  rule: "#cbd5e1",
});

/** Compact: dense spacing, muted titles and inline skills to fit more on one page. */
export const COMPACT_SPEC: TemplateSpec = Object.freeze<TemplateSpec>({
  id: "compact",
  label: "Compact",
  description: "Tighter spacing to fit more on one page.",
  paper: COMPACT_PAPER,
  page: { paddingX: 28, paddingY: 26 },
  font: { body: 8, lineHeight: 1.35, meta: 8, family: "plus-jakarta-sans" },
  gap: { section: 7, entry: 3, line: 1 },
  header: { variant: "rule", nameSize: 14, headlineSize: 8.5, paddingBottom: 6, contact: "separator", align: "left", separator: "|", contactOrder: CONTACT_ITEMS },
  heading: { variant: "plain", size: 8, letterSpacing: 0.5, color: "muted", case: "upper", weight: 700 },
  skills: "inline",
  entry: { layout: "role-first", date: "right" },
  projects: { tech: "line", org: "title" },
  bullet: "•",
  dateFormat: "short",
});
