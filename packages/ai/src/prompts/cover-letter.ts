import {
  coverLetterEvidence, coverLetterTemplate, filterEmailLines, hasUnsupportedCompanyPraise,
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

// Check one sentence at a time to avoid the email's whole-draft line cap.
// Job duties never supply evidence. Preserve source attribution and polarity.
export function filterCoverLetter({ resume, extraction }: Input, answer: Answer, copyId: string) {
  const sources = coverLetterEvidence(resume, extraction);
  const safe = (text: string) => {
    if (hasUnsupportedCompanyPraise(text) || /[\r\n@]|[.!?]\s+\p{Lu}/u.test(text)) return false;
    const checked = filterEmailLines(resume, [text], extraction);
    return checked.lines.length === 1 && !checked.cut;
  };
  const kept = new Map<number, string>();
  const allowed = new Set(words(fitWords));
  for (const { index, sentence } of answer.evidence) {
    const source = sources[index];
    if (!source || kept.has(index) || !safe(sentence)) continue;
    const expected = "I " + source.text;
    if (sentence.trim() !== expected) continue;
    kept.set(index, expected);
    for (const term of source.matches) for (const word of words(term)) allowed.add(word);
  }
  const fit = [...new Set(answer.fit.filter(line =>
    /^(I would like to |I am interested in )/.test(line) && safe(line)
    && /^[^!?]+\.$/.test(line) && words(line).every(word => allowed.has(word))
  ))].slice(0, 2);
  if (!fit.length || !kept.has(0)) return null;
  const template = coverLetterTemplate(resume, extraction, copyId);
  const examples = [...kept.keys()].sort((a, b) => a - b).map((index, position, order) => {
    const source = sources[index]!;
    const prior = position ? sources[order[position - 1]!] : undefined;
    const lead = prior?.label === source.label && prior.prefix === source.prefix
      ? "" : source.prefix + " " + source.label + ", ";
    return lead + kept.get(index);
  }).join(" ");
  return {
    data: [template[0]!, examples, fit.join(" "), template.at(-1)!],
    droppedSuggestions: answer.evidence.length + answer.fit.length - kept.size - fit.length,
  };
}
