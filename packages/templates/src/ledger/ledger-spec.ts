import { CONTACT_ITEMS } from "@jobtechuko/shared";
import type { TemplatePaper, TemplateSpec } from "../spec";

export const LEDGER_PAPER: TemplatePaper = Object.freeze<TemplatePaper>({
  paper: "#ffffff", ink: "#0f172a", muted: "#475569", accent: "#1e3a8a", rule: "#cbd5e1",
});

export const LEDGER_SPEC: TemplateSpec = Object.freeze<TemplateSpec>({
  id: "ledger",
  label: "Ledger",
  description: "Compact company and date rows.",
  paper: LEDGER_PAPER,
  page: { paddingX: 36, paddingY: 32 },
  font: { body: 8.5, lineHeight: 1.32, meta: 8.5, family: "arimo" },
  gap: { section: 8, entry: 4.5, line: 1.5 },
  header: { variant: "rule", nameSize: 17, headlineSize: 10, paddingBottom: 8, contact: "separator", align: "left", separator: "|", contactOrder: CONTACT_ITEMS },
  heading: { variant: "rule", size: 9, letterSpacing: 0.54, color: "ink", case: "upper", weight: 700 },
  titles: Object.freeze({"skills": "Key Skills"}),
  skills: "inline",
  entry: { layout: "company-first", date: "right" },
  projects: { tech: "line", org: "title" },
  bullet: "•",
  dateFormat: "short",
});
