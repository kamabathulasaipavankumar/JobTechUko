import { PersonalInfoSchema, ResumeSchema, type Resume } from "@jobtechuko/shared";
import { parseField, resolveField } from "./find-field";
import type { SectionRegistry } from "./section-registry";
import type { EditorSectionKey } from "./sections";

export type InlineBridge = {
  registry: SectionRegistry;
  userInput: (section: EditorSectionKey) => void;
  reportInvalid?: (field: InlineField, invalid: boolean) => void;
  undo: () => void;
  redo: () => void;
};

export const inlineFields = {
  fullName: { section: "personal", label: "full name", max: PersonalInfoSchema.shape.fullName.maxLength! },
  headline: { section: "personal", label: "headline", max: PersonalInfoSchema.shape.headline.unwrap().maxLength! },
  summary: { section: "summary", label: "summary", max: ResumeSchema.shape.summary.unwrap().maxLength! },
} as const;
export type InlineField = keyof typeof inlineFields;

export function inlineField(key: string, printed: Resume, bridge: InlineBridge) {
  const target = parseField(key);
  if (!target?.field || !Object.hasOwn(inlineFields, target.field)) return;
  const handle = bridge.registry.get(target.section);
  if (!handle?.writeText || !handle.read().valid || !resolveField(target, printed, handle.raw?.())) return;
  return target.field as InlineField;
}

export function inlineError(field: InlineField, value: string) {
  if (field === "fullName" && !value.trim()) return "Enter your full name.";
  if (field !== "summary" && /[\r\n]/.test(value)) return "Use one line for this field.";
  const { max } = inlineFields[field];
  return value.length > max ? `Use at most ${max} characters (${value.length} entered).` : "";
}

export function insertPlainText(value: string, start: number, end: number, text: string) {
  const plain = text.replace(/\r\n?/g, "\n");
  return { value: value.slice(0, start) + plain + value.slice(end), caret: start + plain.length };
}
