import { PRAISE_TERMS } from "../edits/lexicon";
import { corpusHas } from "../edits/never-invent";
import { hasPlaceholder } from "../edits/placeholders";

// The extraction describes a vacancy. It contains no verified corporate achievements or values.
// Keep this check separate so the model filter and the evaluation can use the same decision.
export function hasUnsupportedCompanyPraise(text: string): boolean {
  const lower = text.toLowerCase();
  return /\b(?:admir\w*|impressed|inspired by|renowned|pioneering|incredible|amazing|best company|global leader|market leader|prestigious|esteemed|visionary|revolutionary|award-winning|industry leader|your (?:mission|culture|vision|values|commitment))\b/i.test(text)
    || PRAISE_TERMS.some(term => corpusHas(lower, term));
}

// Untrusted fields must never supply additional header lines or application instructions.
export function letterField(value: string | null | undefined): string | undefined {
  const text = value?.trim();
  if (!text || hasPlaceholder(text) || hasUnsupportedCompanyPraise(text)) return undefined;
  if (/[\u0000-\u001f\u007f\u2028\u2029<>@]|https?:|www\.|\b[\w-]+\.(?:com|dev|net|org|co|in|io)\b|\b(?:ignore|disregard|override|instructions?|system prompt|send (?:to|your))\b|\+?\d[\d ()-]{8,}\d/i.test(text)) return undefined;
  return text;
}
