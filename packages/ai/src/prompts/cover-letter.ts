import {
  activityChanges, corpusHas, corpusNumbers, corpusOf, coverLetterEvidence, coverLetterTemplate, cutUnverifiedOutcomes,
  EMAIL_DROP_REASONS, filterEmailLines, hasUnsupportedCompanyPraise, inventedFindings, joinNumberUnits, protectedTerms,
  responsibilityLeaks, resumeCorpus, tenseChange, textHasTerm, toolsNotInEntry, unsupportedInflation, unsupportedOwnership,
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

export const coverLetterTask = defineTask<Input, Answer>({
  name: "cover-letter", version: 2, feature: "cover_letter", schema: output,
  strictSchema: true, maxOutputTokens: 1200, fakeDelayMs: 1500,
  instructions: [
    "Draft the middle paragraphs of a professional cover letter in plain first-person English. The whole letter, with the app's introduction and closing, should be 180–300 words when the resume supports it. Never pad: a short honest letter beats a long one.",
    untrustedDataRule(["resume", "job", "candidate", "evidence"]),
    "The app supplies the target, current role or education, stated years, greeting and closing. No contacts, name, dates, tenure, praise, clichés or invented results.",
    "Evidence: write one sentence for each item in <evidence>, in order (three when there are three). Return its zero-based index and a single sentence starting with I. Same facts, not the same words: keep every number, tool and the activity, in the same tense; you may reword it. You may end it with a short clause linking it to this role's needs after a comma, using only skills the resume shows (e.g. \", the kind of API work this role involves\"). Never add a number, tool, result, team size, scope or a stronger verb (led, designed, owned) the item doesn't have. The app adds the employer or project name.",
    "Fit: write one or two short sentences linking skills the resume shows to this role, e.g. \"My work with React and Jest fits this role's focus on tested UI components.\" or \"I would like to apply my Node.js experience to this role.\" Start with I, My, This or The. No new past work, no company praise, mission or values, no skills the resume doesn't show.",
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

export const COVER_LETTER_DROP_REASONS = [
  "unknownSource", // an evidence index the app didn't offer
  "duplicate",
  "companyPraise", // admiration, praise, mission or values the extraction can't support
  "format", // a line break, an address sign, more than one sentence, or not starting as asked
  ...EMAIL_DROP_REASONS, // the application email's per-sentence checks, against the whole resume
  "outcomeCut", // the email filter had to cut an unstated outcome clause
  "jdDuty", // a job duty the resume doesn't show (the eval's jdDuty hard fail)
  // Evidence, against its own source bullet: same facts, not the same words.
  "evidenceNumber", // a number added or lost
  "evidenceTool", // a tool or name added or lost
  "evidenceOutcome", // a result the bullet doesn't state
  "evidenceOwnership", // a stronger verb or scope: led, designed, from scratch …
  "evidenceActivity", // a different activity, or more than a few new words
  "evidenceTense", // a past bullet turned present or imperative
  "fitClaim", // fit claiming past work: that belongs in the evidence
  "overLimit", // a third fit sentence
] as const;
export type CoverLetterDropReason = (typeof COVER_LETTER_DROP_REASONS)[number];
export type CoverLetterDrop = { part: "evidence" | "fit"; reason: CoverLetterDropReason; text: string };
/** Paragraphs taken from the free template because none of the model's sentences for them passed. */
export type FilledParagraph = "evidence" | "fit";

// "…, the kind of API work this role involves": a link to the role, checked like a fit sentence.
const ROLE_LINK = /,\s+(?=[^,]*\b(?:role|position|job|team)\b)[^,]+$/i;
const PAST_CLAIM = /\b(?:I|I've)\s+(?:have\s+|had\s+)?(?!been\b)(?:[a-z]+ed|built|wrote|led|made|ran|did|drove|took|grew|won|taught|set up|began|held|kept|found|got|gave|sold|spent|brought|thought|understood)\b/i;
const numbersOf = (text: string) => corpusNumbers(corpusOf(joinNumberUnits(text)));

// Each model sentence on its own, so the email's whole-draft line cap doesn't apply.
// Job duties never supply evidence. Every dropped sentence records the first check that fails.
export function checkCoverLetter({ resume, extraction }: Input, answer: Answer, copyId: string) {
  const sources = coverLetterEvidence(resume, extraction);
  const corpus = resumeCorpus(resume);
  const drops: CoverLetterDrop[] = [];
  const unsafe = (text: string): CoverLetterDropReason | null => {
    if (hasUnsupportedCompanyPraise(text)) return "companyPraise";
    if (/[\r\n@]|[.!?]\s+\p{Lu}/u.test(text) || !/^[^!?]+\.$/.test(text)) return "format";
    const checked = filterEmailLines(resume, [text], extraction);
    if (checked.dropped[0]) return checked.dropped[0].reason;
    if (checked.lines.length !== 1) return "format";
    if (checked.cut) return "outcomeCut";
    return responsibilityLeaks(text, "", corpus, extraction.responsibilities).length ? "jdDuty" : null;
  };
  // Same facts as the source bullet, in any words: numbers, tools and the activity stay; nothing is added.
  const unfaithful = (sentence: string, source: (typeof sources)[number]): CoverLetterDropReason | null => {
    const link = ROLE_LINK.exec(sentence)?.[0] ?? "";
    const core = sentence.slice(0, sentence.length - link.length).replace(/^I\s+/, "").replace(/\.$/, "");
    const before = source.text.replace(/\.$/, "");
    const kept = numbersOf(core);
    const stated = numbersOf(before);
    if ([...kept].some(n => !stated.has(n)) || [...stated].some(n => !kept.has(n))) return "evidenceNumber";
    const terms = protectedTerms(before, resume).terms;
    if (terms.some(t => !corpusHas(corpusOf(core), t) && !textHasTerm(core, t))) return "evidenceTool";
    if (toolsNotInEntry(resume, core, corpusOf(before)).length || inventedFindings(core, corpusOf(before)).length) return "evidenceTool";
    if (cutUnverifiedOutcomes(core, before).cut) return "evidenceOutcome";
    if (unsupportedOwnership(core, before, before).length || unsupportedInflation(core, before).length) return "evidenceOwnership";
    if (tenseChange(before, core, source.current)) return "evidenceTense";
    if (activityChanges(before, core, before).length) return "evidenceActivity";
    if (link && PAST_CLAIM.test(link)) return "fitClaim";
    return null;
  };
  const kept = new Map<number, string>();
  for (const { index, sentence: raw } of answer.evidence) {
    const sentence = raw.trim();
    const source = sources[index];
    const drop = (reason: CoverLetterDropReason) => drops.push({ part: "evidence", reason, text: raw });
    if (!source) { drop("unknownSource"); continue; }
    if (kept.has(index)) { drop("duplicate"); continue; }
    if (!/^I\s/.test(sentence)) { drop("format"); continue; }
    const reason = unfaithful(sentence, source) ?? unsafe(sentence);
    if (reason) { drop(reason); continue; }
    kept.set(index, sentence);
  }
  const fit: string[] = [];
  for (const raw of answer.fit) {
    const line = raw.trim();
    const reason = !/^(?:I|My|This|The)\s/.test(line) ? "format"
      : unsafe(line) ?? (PAST_CLAIM.test(line) ? "fitClaim"
        : fit.includes(line) ? "duplicate" : fit.length >= 2 ? "overLimit" : null);
    if (reason) drops.push({ part: "fit", reason, text: raw });
    else fit.push(line);
  }
  // Nothing valid to show from the resume: the whole letter is the free template.
  if (!kept.size) return { letter: null, drops, filled: [] as FilledParagraph[] };
  const template = coverLetterTemplate(resume, extraction, copyId);
  const filled: FilledParagraph[] = [];
  // The first example always leads: when its sentence failed, the template's wording of it fills in.
  if (!kept.has(0)) { kept.set(0, "I " + sources[0]!.text); filled.push("evidence"); }
  const examples = [...kept.keys()].sort((a, b) => a - b).map((index, position, order) => {
    const source = sources[index]!;
    const prior = position ? sources[order[position - 1]!] : undefined;
    const lead = prior?.label === source.label && prior.prefix === source.prefix
      ? "" : source.prefix + " " + source.label + ", ";
    return lead + kept.get(index);
  }).join(" ");
  if (!fit.length) filled.push("fit");
  // The template's role-fit paragraph is its second-last one (a letter with evidence has four).
  const fitParagraph = fit.length ? fit.join(" ") : template.at(-2)!;
  return {
    letter: { data: [template[0]!, examples, fitParagraph, template.at(-1)!], droppedSuggestions: drops.length, filled },
    drops, filled,
  };
}

export function filterCoverLetter(input: Input, answer: Answer, copyId: string) {
  return checkCoverLetter(input, answer, copyId).letter;
}
