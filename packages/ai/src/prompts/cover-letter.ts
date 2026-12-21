import {
  activityChanges, corpusHas, corpusNumbers, corpusOf, coverLetterEvidence, coverLetterTemplate, cutUnverifiedOutcomes,
  evidenceLead, EMAIL_DROP_REASONS, filterEmailLines, hasUnsupportedCompanyPraise, inventedFindings, joinNumberUnits, limitJobTitle, protectedTerms,
  responsibilityLeaks, resumeCorpus, tenseChange, textHasTerm, toolsNotInEntry, unsupportedCompanyClaim, unsupportedInflation, unsupportedIntensity, unsupportedOwnership,
  untrusted, untrustedDataRule, type JobExtraction, type Resume,
} from "@jobtechuko/shared";
import { z } from "zod";
import { defineTask } from "../task";
import { candidateForEmail, jobForEmail, resumeForApplication } from "./application-email";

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

// Never infer study from a skill listing or a completed certificate.
function learningLines(resume: Resume, job: JobExtraction) {
  const relevant = (text: string) => [...job.mustHave, ...job.niceToHave].some(term => textHasTerm(text, term));
  const lines = resume.skills.flatMap(group => {
    const lead = /^learning$/i.test(group.category) ? "I am learning"
      : /^familiar$/i.test(group.category) ? "I am familiar with" : null;
    return lead ? group.skills.filter(relevant).map(skill => lead + " " + skill + ".") : [];
  });
  for (const cert of resume.certifications) {
    if (relevant(cert.name)) lines.push("My certifications include " + cert.name + ".");
  }
  return lines;
}

export const coverLetterTask = defineTask<Input, Answer>({
  name: "cover-letter", version: 6, feature: "cover_letter", schema: output,
  strictSchema: true, maxOutputTokens: 1200, fakeDelayMs: 1500,
  instructions: [
    "Draft the middle paragraphs of a professional cover letter in plain first-person English. The body, with the app's introduction and closing, should be 250–350 words when the resume supports it. Never pad: a short honest letter beats a long one.",
    untrustedDataRule(["resume", "job", "candidate", "evidence", "learning"]),
    "The app supplies the target, current role or education, stated years, greeting and closing. No contacts, name, dates, tenure, praise, clichés or invented results.",
    "Evidence: write one sentence for each item in <evidence>, in order (up to four, current then previous work). Return its zero-based index and a single sentence starting with I. Same facts, not the same words: keep every number, tool and the activity, in the same tense; you may reword it. State only what I did. Do not append a role link, interpretation or filler clause. Put role fit only in the fit paragraph. Never add a number, tool, result, team size, scope or a stronger verb (led, designed, owned) the item doesn't have. The app adds the employer or project name.",
    "For fit you may use an exact sentence from <learning> when relevant. Otherwise mention learning, familiarity or certification only if explicitly stated in the cited bullet. Never infer ongoing study. Emphasise enterprise applications, performance or end-to-end delivery only in evidence where that bullet supports it.",
    "Fit: explain motivation through role fit. Match skills to the supplied job terms. Write one or two short sentences linking skills the resume shows to this role, e.g. \"My work with React and Jest fits this role's focus on tested UI components.\" or \"I would like to apply my Node.js experience to this role.\" Start with I, My, This or The. Do not infer products or business activities from the employer name. No new past work, no company praise, mission or values, no skills the resume doesn't show.",
  ].join("\n"),
  prompt: ({ resume, extraction }) => [
    untrusted("resume", serialize(resumeForApplication(resume), resume), 60000),
    untrusted("job", serialize(jobForEmail(resume, extraction, null), resume), 8000),
    untrusted("learning", serialize(learningLines(resume, extraction), resume), 2000),
    untrusted("candidate", serialize(candidateForEmail(resume), resume), 4000),
    untrusted("evidence", serialize(coverLetterEvidence(resume, extraction, 4), resume), 6000),
  ].join("\n"),
  fake: ({ resume, extraction }) => ({
    evidence: coverLetterEvidence(resume, extraction, 4).map(({ text }, index) => ({ index, sentence: "I " + text })),
    fit: ["I would like to apply my skills in this role."],
  }),
});

export const COVER_LETTER_DROP_REASONS = [
  "unknownSource", // an evidence index the app didn't offer
  "duplicate",
  "companyClaim", // business or product description absent from stored job facts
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

// Strip model commentary before validating the remaining claim against its bullet.
const COMMENTARY = /,\s+(?:the kind of\b|aligning with\b|reinforcing\b|which (?:aligns with|matches|fits)\b).*/i;
// Other role links still go through the existing safety checks before removal.
const ROLE_LINK = /,\s+(?=[^,]*\b(?:role|position|job|team)\b)[^,]+$/i;
const PAST_CLAIM = /\b(?:I|I've)\s+(?:have\s+|had\s+)?(?!been\b)(?:[a-z]+ed|built|wrote|led|made|ran|did|drove|took|grew|won|taught|set up|began|held|kept|found|got|gave|sold|spent|brought|thought|understood)\b/i;
const numbersOf = (text: string) => corpusNumbers(corpusOf(joinNumberUnits(text)));

// These claims need evidence in the cited bullet. Fit has no cited bullet.
function unsupportedEmphasis(line: string, bullet: string) {
  return [/\benterprise\b/i, /\bperformance\b/i, /\bend[- ]to[- ]end\b/i,
    /\bupskill\w*\b/i, /\b(?:am |currently |been )learning\b/i, /\b(?:certified|certifications?)\b/i, /\bstudying\b/i, /\bfamiliar with\b/i]
    .some(pattern => pattern.test(line) && !pattern.test(bullet));
}

// Each model sentence on its own, so the email's whole-draft line cap doesn't apply.
// Job duties never supply evidence. Every dropped sentence records the first check that fails.
export function checkCoverLetter({ resume, extraction }: Input, answer: Answer, copyId: string) {
  const sources = coverLetterEvidence(resume, extraction, 4);
  const corpus = resumeCorpus(resume);
  const drops: CoverLetterDrop[] = [];
  const unsafe = (text: string): CoverLetterDropReason | null => {
    if (hasUnsupportedCompanyPraise(text)) return "companyPraise";
    if (/[\r\n@]|[.!?]\s+\p{Lu}/u.test(text) || !/^[^!?]+\.$/.test(text)) return "format";
    const checked = filterEmailLines(resume, [text], extraction);
    if (checked.dropped[0]) return checked.dropped[0].reason;
    if (checked.lines.length !== 1) return "format";
    if (checked.cut) return "outcomeCut";
    if (responsibilityLeaks(text, "", corpus, extraction.responsibilities).length) return "jdDuty";
    return unsupportedCompanyClaim(text, extraction) ? "companyClaim" : null;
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
    if (unsupportedIntensity(core, corpusOf(before)).length) return "inflation";
    if (tenseChange(before, core, source.current)) return "evidenceTense";
    if (activityChanges(before, core, before).length) return "evidenceActivity";
    if (link && PAST_CLAIM.test(link)) return "fitClaim";
    return null;
  };
  const kept = new Map<number, string>();
  for (const { index, sentence: raw } of answer.evidence) {
    const sentence = raw.trim().replace(COMMENTARY, ".");
    const source = sources[index];
    const drop = (reason: CoverLetterDropReason) => drops.push({ part: "evidence", reason, text: raw });
    if (!source) { drop("unknownSource"); continue; }
    if (kept.has(index)) { drop("duplicate"); continue; }
    if (!/^I\s/.test(sentence)) { drop("format"); continue; }
    const reason = unfaithful(sentence, source) ?? unsafe(sentence)
      ?? (unsupportedEmphasis(sentence, source.text) ? "evidenceActivity" : null);
    if (reason) { drop(reason); continue; }
    const link = ROLE_LINK.exec(sentence)?.[0];
    kept.set(index, link && !source.text.endsWith(link) ? sentence.slice(0, -link.length) + "." : sentence);
  }
  const learning = learningLines(resume, extraction);
  const fit: string[] = [];
  for (const raw of answer.fit) {
    const line = raw.trim();
    const reason = !/^(?:I|My|This|The)\s/.test(line) ? "format"
      : unsafe(line) ?? ((!learning.includes(line) && unsupportedEmphasis(line, "")) || PAST_CLAIM.test(line) ? "fitClaim"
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
    return evidenceLead(source, prior) + kept.get(index);
  }).join(" ");
  if (!fit.length) filled.push("fit");
  // The template's role-fit paragraph is its second-last one (a letter with evidence has four).
  const fitParagraph = fit.length ? fit.join(" ") : template.at(-2)!;
  return {
    letter: { data: limitJobTitle([template[0]!, examples, fitParagraph, template.at(-1)!], extraction.role), droppedSuggestions: drops.length, filled },
    drops, filled,
  };
}

export function filterCoverLetter(input: Input, answer: Answer, copyId: string) {
  return checkCoverLetter(input, answer, copyId).letter;
}
