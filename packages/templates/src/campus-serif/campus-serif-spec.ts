import { CONTACT_ITEMS } from "@jobtechuko/shared";
import type { TemplatePaper, TemplateSpec } from "../spec";

export const CAMPUS_SERIF_PAPER: TemplatePaper = Object.freeze<TemplatePaper>({
  paper: "#ffffff", ink: "#0f172a", muted: "#475569", accent: "#9f1239", rule: "#cbd5e1",
});

export const CAMPUS_SERIF_SPEC: TemplateSpec = Object.freeze<TemplateSpec>({
  id: "campus-serif",
  label: "Campus Serif",
  description: "Academic typography with fine rules.",
  paper: CAMPUS_SERIF_PAPER,
  page: { paddingX: 32, paddingY: 32 },
  font: { body: 8.5, lineHeight: 1.4, meta: 8.5, family: "source-serif-4" },
  gap: { section: 10, entry: 4.5, line: 1.5 },
  header: { variant: "plain", nameSize: 21, headlineSize: 10, paddingBottom: 8, contact: "separator", align: "center", separator: "|", contactOrder: CONTACT_ITEMS },
  heading: { variant: "rule", size: 11, letterSpacing: 0, color: "accent", case: "title", weight: 600 },
  skills: "lines",
  entry: { layout: "role-first", date: "right" },
  projects: { tech: "inline", org: "title" },
  bullet: "•",
  dateFormat: "short",
});
