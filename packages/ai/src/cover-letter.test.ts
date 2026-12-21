import { coverLetterTemplate, ResumeSchema, sampleResume, UI_ENGINEER_RESUME, UI_ENGINEER_EXTRACTION, type JobExtraction } from "@jobtechuko/shared";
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
});

it("fills only the failed paragraph from the free template and records it", () => {
  const template = coverLetterTemplate(resume, extraction, "copy");
  const noFit = checkCoverLetter(input, { ...answer, fit: ["I would like to join your prestigious company."] }, "copy");
  expect(noFit.filled).toEqual(["fit"]);
  expect(noFit.letter?.data[2]).toBe(template[2]);
  expect(noFit.letter?.data[1]).toBe(filter(answer)?.data[1]);
  // A later example passed, the first didn't: the template's wording of the first one leads.
  const second = answer.evidence[1]!;
  const firstFailed = checkCoverLetter(input, { ...answer, evidence: [{ index: 0, sentence: "I built 3000 services." }, second] }, "copy");
  expect(firstFailed.filled).toEqual(["evidence"]);
  expect(firstFailed.letter?.data[1]).toBe(filter(answer)?.data[1]);
  expect(firstFailed.letter?.data[1]).not.toContain("3000");
  expect(filter(answer)).toMatchObject({ filled: [] });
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
    evidence: [first, first, { index: 9, sentence: "I built it." }, { index: 1, sentence: "Built it." },
      { index: 1, sentence: answer.evidence[1]!.sentence + " Then more." }],
    fit: [...answer.fit, ...answer.fit, "I would like to admire Example Systems.", "Excited to join.", "I would like to help!",
      "I built REST APIs in Node.js.", "I am interested in learning more about this role.", "I would like to work with the team."],
  }, "copy");
  expect(checked.drops.map(d => `${d.part}:${d.reason}`)).toEqual([
    "evidence:duplicate", "evidence:unknownSource", "evidence:format", "evidence:format",
    "fit:duplicate", "fit:companyPraise", "fit:format", "fit:format", "fit:fitClaim", "fit:overLimit",
  ]);
  expect(checked.letter?.droppedSuggestions).toBe(checked.drops.length);
  expect(checked.filled).toEqual([]);
  expect(checkCoverLetter(input, { evidence: [], fit: [] }, "copy")).toMatchObject({ letter: null, filled: [] });
});

it("uses the same employer wording for model evidence and template fills", () => {
  const resume = ResumeSchema.parse(UI_ENGINEER_RESUME);
  Object.assign(resume.experience[0]!, { organization: "Example Software Pvt Ltd Bengaluru", location: "Bengaluru" });
  const data = { resume, extraction: UI_ENGINEER_EXTRACTION };
  expect(coverLetterTask.prompt(data)).not.toContain("Example Software Pvt Ltd Bengaluru");
  const answer = coverLetterTask.fake(data);
  for (const evidence of [answer.evidence, answer.evidence.slice(1)]) {
    const result = filterCoverLetter(data, { ...answer, evidence }, "copy");
    expect(result?.data[1]).toMatch(/^In this role, I /);
    expect(result?.data[0]).toContain("at Example Software Pvt Ltd");
  }
});

it.each(["extensive", "regularly", "deep", "strong", "expert", "highly"])("rejects unsupported %s in letter fit", word => {
  const line = word === "regularly" ? "I regularly use SQL." : word === "highly" ? "I am highly skilled in SQL." : "My " + word + " SQL skills fit this role.";
  const result = checkCoverLetter(input, { ...answer, fit: [line] }, "copy");
  expect(result.drops.some(drop => drop.text === line)).toBe(true);
  expect(result.letter?.data).not.toContain(line);
});

it("counts the generated introduction toward the two job-title mentions", () => {
  const result = checkCoverLetter(input, { ...answer, fit: [
    "The Backend Developer position interests me.", "I would like to discuss the Backend Developer role.",
  ] }, "copy");
  expect(result.letter?.data.join(" ").match(/backend developer/gi)).toHaveLength(2);
  expect(result.letter?.data.join(" ")).toContain("I would like to discuss this role.");
});
