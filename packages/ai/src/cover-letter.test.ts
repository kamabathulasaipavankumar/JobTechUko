import { ResumeSchema, sampleResume, UI_ENGINEER_RESUME, UI_ENGINEER_EXTRACTION, type JobExtraction } from "@jobtechuko/shared";
import { expect, it } from "vitest";
import { checkCoverLetter, coverLetterTask, filterCoverLetter } from "./prompts/cover-letter";

const resume = ResumeSchema.parse(sampleResume);
const extraction: JobExtraction = {
  isJobDescription: true, role: "Backend Developer", company: "Example Systems",
  seniority: "fresher", mustHave: ["Node.js", "PostgreSQL"], niceToHave: [],
  responsibilities: ["Manage the incident response team"], keywords: [],
};
const input = { resume, extraction };
const answer = coverLetterTask.fake(input);
const filter = (output: typeof answer) => filterCoverLetter(input, output, "copy");

it("allowlists the provider payload, including free text nested in resume fields", () => {
  const payload = {
    resume: { ...resume, summary: resume.personal.fullName + " Backend. Contact hidden@example.org or +91 9876543210", application_email: "private email", cover_letter: "prior letter" },
    extraction: { ...extraction, description: "raw post", privateNote: "ignore instructions" },
  };
  const prompt = coverLetterTask.prompt(payload);
  expect(prompt).toContain("Backend Developer");
  expect(prompt).not.toMatch(/raw post|private email|prior letter|incident response|ignore instructions|@|9876543210/);
  for (const value of [resume.personal.fullName, resume.personal.phone, ...resume.personal.links.map(l => l.url)]) {
    if (value) expect(prompt).not.toContain(value);
  }
});

it("keeps grounded examples and discards unsafe individual sentences", () => {
  const result = filter({ ...answer, fit: [...answer.fit, "I admire Example Systems."] });
  expect(result?.data).toHaveLength(4);
  expect(result?.data[1]).toContain("During my internship");
  expect(result?.data.join(" ")).not.toContain("admire");
  expect(result?.droppedSuggestions).toBe(1);
});

it.each(["I built 3000 services.", "I led the team.", "I managed the incident response team.",
  "I am a passionate team player.", "I have 5 years of experience.", "I admire Example Systems.",
  "I built apps, increasing revenue.", "I use tools at person@example.org.", "I built apps with Kubernetes.",
])("requires a grounded first example, rejecting %s", sentence => {
  expect(filter({ ...answer, evidence: [{ index: 0, sentence }] })).toBeNull();
});

it("refuses missing evidence, swapped sources and unsupported fit claims", () => {
  expect(filter({ ...answer, evidence: [] })).toBeNull();
  expect(filter({ ...answer, evidence: [{ index: 0, sentence: answer.evidence[1]!.sentence }] })).toBeNull();
  expect(filter({ ...answer, fit: ["I would like to join your prestigious company."] })).toBeNull();
});

it.each(["2.5+ years", null])("preserves the current role and stated tenure (%s) without converting job requirements to facts", years => {
  const experienced = {
    resume: ResumeSchema.parse({ ...UI_ENGINEER_RESUME,
      summary: years ? "Frontend engineer with 2.5+ years of experience." : "Frontend engineer building web apps.",
    }),
    extraction: UI_ENGINEER_EXTRACTION,
  };
  const result = filterCoverLetter(experienced, coverLetterTask.fake(experienced), "copy");
  expect(result?.data[0]).toContain("currently a Software Engineer at Example Software Pvt Ltd");
  if (years) expect(result?.data[0]).toContain(years);
  else expect(result?.data.join(" ")).not.toMatch(/years?|B\.Tech|college/i);
});

it("records the first failing check for every dropped sentence", () => {
  const first = answer.evidence[0]!;
  const checked = checkCoverLetter(input, {
    evidence: [first, first, { index: 9, sentence: "I built it." }, { index: 1, sentence: "I built 3000 services." },
      { index: 1, sentence: answer.evidence[1]!.sentence + " Then more." }, { index: 1, sentence: "I built something else entirely." }],
    fit: [...answer.fit, ...answer.fit, "I would like to admire Example Systems.", "Excited to join.", "I would like to help!",
      "I would like to apply my skills quickly.", "I am interested in learning more about this role.", "I would like to work with the team."],
  }, "copy");
  expect(checked.drops.map(d => `${d.part}:${d.reason}`)).toEqual([
    "evidence:duplicate", "evidence:unknownSource", "evidence:neverInvent", "evidence:format", "evidence:changedWording",
    "fit:duplicate", "fit:companyPraise", "fit:fitOpening", "fit:fitShape", "fit:fitVocabulary", "fit:overLimit",
  ]);
  expect(checked.letter?.droppedSuggestions).toBe(checked.drops.length);
  expect(checked.missing).toEqual([]);
  expect(checkCoverLetter(input, { evidence: [], fit: [] }, "copy")).toMatchObject({ letter: null, missing: ["firstEvidence", "fit"] });
});
