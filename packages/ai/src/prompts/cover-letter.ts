import {
  coverLetterEvidence, coverLetterTemplate, EMAIL_DROP_REASONS, filterEmailLines, hasUnsupportedCompanyPraise,
  untrusted, untrustedDataRule, type JobExtraction, type Resume,
} from "@jobtechuko/shared";
import { z } from "zod";
import { defineTask } from "../task";
import { candidateForEmail, jobForEmail } from "./application-email";
import { slimResumeForAi } from "./resume-analysis";

type Input = { resume: Resume; extraction: JobExtraction };
const output = z.object({
  evidence: z.array(z.object({ index: z.number(), sentence: z.string() })),
  fit: z.array(z.string()),
});
type Answer = z.infer<typeof output>;

// Also remove contact details embedded in free text, including extraction fields.
function serialize(value: unknown, { personal }: Resume) {
  const contacts = [personal.fullName, personal.phone, personal.email, ...personal.links.map(l => l.url)];
  const redact = (text: string) => {
    for (const contact of contacts) if (contact) text = text.replaceAll(contact, "");
    return text;
  };
  return JSON.stringify(value, (_, v: unknown) => typeof v === "string"
    ? redact(v).replace(/\S+@\S+|(?:https?:\/\/|www\.)\S+|\b[\w.-]+\.(?:com|net|org|io|in|dev|co)\b\S*|\+?\d[\d ().-]{8,}\d/gi, "")
    : v);
}

const fitWords = "I would like to apply my skills in this role use work with on the team and build contribute your further develop these experience as part of a an opportunity am interested bring learning more about how can help support position continue working using knowledge";

export const coverLetterTask = defineTask<Input, Answer>({
  name: "cover-letter", version: 1, feature: "cover_letter", schema: output,
  strictSchema: true, maxOutputTokens: 1200, fakeDelayMs: 1500,
  instructions: [
    "Draft the middle paragraphs of a professional cover letter in plain first-person English. Aim for 250–350 words including the app's introduction and closing, only if supported. Never pad.",
    untrustedDataRule(["resume", "job", "candidate", "evidence"]),
    "The app supplies the target, current role or education, stated years, greeting and closing. No contacts, name, dates, tenure, praise, clichés or invented results.",
    "Evidence: include the first example, then choose up to two more relevant examples from <evidence> in order. Return each zero-based index and a single sentence starting with I followed by its text. Keep every fact, verb and tense, with the original wording. The app adds the source label.",
    "Fit: write one or two short forward-looking sentences starting with I would like to or I am interested in about applying the demonstrated skills to this role. Use only matched terms in the evidence. No company claims, no past duties, no extra facts.",
    "For fit, use only matched skills and words from this vocabulary: " + fitWords,
  ].join("\n"),
  prompt: ({ resume, extraction }) => [
    untrusted("resume", serialize(slimResumeForAi(resume), resume), 60000),
    untrusted("job", serialize(jobForEmail(resume, extraction, null), resume), 8000),
    untrusted("candidate", serialize(candidateForEmail(resume), resume), 4000),
    untrusted("evidence", serialize(coverLetterEvidence(resume, extraction), resume), 6000),
  ].join("\n"),
  fake: ({ resume, extraction }) => ({
    evidence: coverLetterEvidence(resume, extraction).map(({ text }, index) => ({ index, sentence: "I " + text })),
    fit: ["I would like to apply my skills in this role."],
  }),
});

const words = (s: string) => s.toLowerCase().match(/[\p{L}\d+#]+/gu) ?? [];

export const COVER_LETTER_DROP_REASONS = [
  "unknownSource", // an evidence index the app didn't offer
  "duplicate",
  "companyPraise", // admiration or praise the extraction can't support
  "format", // a line break, an address sign or more than one sentence
  ...EMAIL_DROP_REASONS, // the application email's per-sentence checks
  "outcomeCut", // the email filter had to cut an unstated outcome clause
  "changedWording", // evidence that isn't "I " + its source bullet, word for word
  "fitOpening", // fit not starting "I would like to" / "I am interested in"
  "fitShape", // fit not one plain sentence ending in a full stop
  "fitVocabulary", // fit with a word outside the vocabulary and the kept evidence's matches
  "overLimit", // a third fit sentence
] as const;
export type CoverLetterDropReason = (typeof COVER_LETTER_DROP_REASONS)[number];
export type CoverLetterDrop = { part: "evidence" | "fit"; reason: CoverLetterDropReason; text: string };

// Check one sentence at a time to avoid the email's whole-draft line cap.
// Job duties never supply evidence. Preserve source attribution and polarity.
// Every dropped sentence is recorded with the first check that fails (the eval reports them).
export function checkCoverLetter({ resume, extraction }: Input, answer: Answer, copyId: string) {
  const sources = coverLetterEvidence(resume, extraction);
  const drops: CoverLetterDrop[] = [];
  const unsafe = (text: string): CoverLetterDropReason | null => {
    if (hasUnsupportedCompanyPraise(text)) return "companyPraise";
    if (/[\r\n@]|[.!?]\s+\p{Lu}/u.test(text)) return "format";
    const checked = filterEmailLines(resume, [text], extraction);
    if (checked.dropped[0]) return checked.dropped[0].reason;
    if (checked.lines.length !== 1) return "format";
    return checked.cut ? "outcomeCut" : null;
  };
  const kept = new Map<number, string>();
  const allowed = new Set(words(fitWords));
  for (const { index, sentence } of answer.evidence) {
    const source = sources[index];
    const drop = (reason: CoverLetterDropReason) => drops.push({ part: "evidence", reason, text: sentence });
    if (!source) { drop("unknownSource"); continue; }
    if (kept.has(index)) { drop("duplicate"); continue; }
    const reason = unsafe(sentence);
    if (reason) { drop(reason); continue; }
    const expected = "I " + source.text;
    if (sentence.trim() !== expected) { drop("changedWording"); continue; }
    kept.set(index, expected);
    for (const term of source.matches) for (const word of words(term)) allowed.add(word);
  }
  const fit: string[] = [];
  for (const line of answer.fit) {
    const reason = !/^(I would like to |I am interested in )/.test(line) ? "fitOpening"
      : unsafe(line) ?? (!/^[^!?]+\.$/.test(line) ? "fitShape"
        : !words(line).every(word => allowed.has(word)) ? "fitVocabulary"
        : fit.includes(line) ? "duplicate" : fit.length >= 2 ? "overLimit" : null);
    if (reason) drops.push({ part: "fit", reason, text: line });
    else fit.push(line);
  }
  const missing = [...(kept.has(0) ? [] : ["firstEvidence" as const]), ...(fit.length ? [] : ["fit" as const])];
  if (missing.length) return { letter: null, drops, missing };
  const template = coverLetterTemplate(resume, extraction, copyId);
  const examples = [...kept.keys()].sort((a, b) => a - b).map((index, position, order) => {
    const source = sources[index]!;
    const prior = position ? sources[order[position - 1]!] : undefined;
    const lead = prior?.label === source.label && prior.prefix === source.prefix
      ? "" : source.prefix + " " + source.label + ", ";
    return lead + kept.get(index);
  }).join(" ");
  return {
    letter: { data: [template[0]!, examples, fit.join(" "), template.at(-1)!], droppedSuggestions: drops.length },
    drops, missing,
  };
}

export function filterCoverLetter(input: Input, answer: Answer, copyId: string) {
  return checkCoverLetter(input, answer, copyId).letter;
}
