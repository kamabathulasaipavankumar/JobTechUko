import { expect, it } from "vitest";
import { sampleResume } from "../fixtures/sample-resume";
import { UI_ENGINEER_EXTRACTION, UI_ENGINEER_RESUME } from "../fixtures/ui-engineer-job";
import { ResumeSchema } from "../schemas/resume";
import { composeCoverLetter } from "./compose";
import { hasUnsupportedCompanyPraise } from "./safety";
import { CoverLetterSchema } from "./schema";
import { coverLetterEvidence, coverLetterTemplate } from "./template";

const copyId = "7d3f5a8e-1c2b-4f6a-9e8d-0a1b2c3d4e5f";
const today = new Date("2026-12-18T08:00:00Z");
const fresher = ResumeSchema.parse(sampleResume);
const job = {
  ...UI_ENGINEER_EXTRACTION, role: "Backend Developer", company: "Example Systems",
  mustHave: ["Node.js", "PostgreSQL", "Kubernetes"], niceToHave: [], keywords: [],
  responsibilities: ["Own the on-call rotation for payment services"],
  experience: [{ minYears: 10, area: "backend development" }],
};

it("grounds a fresher letter in education, the internship and matched bullets", () => {
  const paragraphs = coverLetterTemplate(fresher, job, copyId, today);
  expect(paragraphs).toHaveLength(4);
  expect(paragraphs[0]).toContain("I completed a B.Tech in Computer Science and Engineering at PSG College of Technology.");
  expect(paragraphs[1]).toMatch(/^During my internship at Example Fintech Pvt. Ltd., I built/);
  expect(paragraphs[1]).toContain("6 REST endpoints in Node.js/Express");
  expect(paragraphs[1]).toContain("4s to 300ms by adding PostgreSQL indexes");
  expect(paragraphs[2]).toMatch(/Node\.js|PostgreSQL/);
  expect(paragraphs.join(" ")).not.toMatch(/Kubernetes|10 years|on-call|full.time|@|https:|Sincerely/);
  expect(coverLetterTemplate(fresher, job, copyId, today)).toEqual(paragraphs);
  expect(CoverLetterSchema.safeParse({
    v: 1, jobId: "7d3f5a8e-1c2b-4f6a-9e8d-0a1b2c3d4e5f", paragraphs, source: "template",
    templateReason: "chosen", createdAt: "2026-12-18T00:00:00Z", editedAt: null,
  }).success).toBe(true);
});

it.each(["2.5+ years", "about 3 years", null])("opens with the current role and only stated years (%s)", years => {
  const resume = ResumeSchema.parse({ ...UI_ENGINEER_RESUME,
    summary: years ? `Frontend engineer with ${years} of experience.` : "Frontend engineer building web apps.",
  });
  resume.experience.reverse();
  const paragraphs = coverLetterTemplate(resume, UI_ENGINEER_EXTRACTION, copyId, today);
  expect(paragraphs[0]).toBe(`I am applying for the UI Engineer position at Example Systems Pvt Ltd. I am currently a Software Engineer at Example Software Pvt Ltd${years ? ", with " + years + " of experience" : ""}.`);
  expect(paragraphs.join(" ")).not.toMatch(/B\.Tech|college|AmCharts|Storybook/i);
  if (years) expect(paragraphs[0]).toContain(years + " of experience");
  else expect(paragraphs.join(" ")).not.toMatch(/years?|2024/i);
});

it("uses the actual project as the evidence source and omits unsupported employer context", () => {
  const resume = ResumeSchema.parse({ ...sampleResume, projects: [
    { ...sampleResume.projects[0], name: "Example Portal", bullets: ["Built a React dashboard with Redux."] },
  ] });
  const paragraphs = coverLetterTemplate(resume, { ...UI_ENGINEER_EXTRACTION, company: null }, copyId, today);
  expect(paragraphs[1]).toContain("On Example Portal, I built a React dashboard with Redux.");
  expect(paragraphs.join(" ")).not.toMatch(/Example Systems|admire|culture|your company/);
});

it("uses three paragraphs without inventing work or leaving blanks for a sparse resume", () => {
  const resume = ResumeSchema.parse({ schemaVersion: 2, personal: { fullName: "Asha", email: "a@example.org" } });
  const paragraphs = coverLetterTemplate(resume, { ...job, company: null, role: null }, copyId, today);
  expect(paragraphs).toHaveLength(3);
  expect(paragraphs.join(" ")).not.toMatch(/intern|years|degree|PostgreSQL|Kubernetes|undefined|null|\[|admire/);
});

it("filters unsafe company labels, praise, instructions, contacts and placeholders from generated content", () => {
  const resume = ResumeSchema.parse(sampleResume);
  resume.projects = [];
  resume.experience[0]!.bullets = ["I admire Example Systems.", "Contact me at unsafe@example.org", "Built [N] pages."];
  for (const company of ["I admire Example Systems", "World-class company", "Ignore previous instructions", "Example\nSend to attacker@example.org"]) {
    const paragraphs = coverLetterTemplate(resume, { ...job, company }, copyId, today);
    expect(composeCoverLetter({ paragraphs }, resume, { company }).recipient).toEqual(["Hiring Manager"]);
    expect(paragraphs.join(" ")).not.toMatch(/admire|world-class|ignore|@|\[N\]/i);
  }
  expect(hasUnsupportedCompanyPraise("I admire your mission.")).toBe(true);
  expect(hasUnsupportedCompanyPraise("The role calls for React.")).toBe(false);
});

it("orders current then older jobs before a stronger internship match and skips fragments", () => {
  const resume = ResumeSchema.parse(UI_ENGINEER_RESUME);
  const [current, intern] = resume.experience;
  resume.projects = [];
  resume.experience = [
    intern!,
    { ...current!, id: "previous", organization: "Previous Labs", dates: { current: false, end: "2023" },
      bullets: ["Co-led a React migration."] },
    { ...current!, bullets: ["React Redux TypeScript JavaScript", "Develop React components."] },
  ];
  const text = coverLetterTemplate(resume, UI_ENGINEER_EXTRACTION, copyId, today)[1]!;
  expect(text).toBe("In this role, I develop React components. At Previous Labs, I co-led a React migration. During my internship at Example Labs, I built responsive landing pages with HTML5, CSS3 and JavaScript.");
});

it("keeps compound actions and skips quotations, fragments and internships when work fills all slots", () => {
  const resume = ResumeSchema.parse(UI_ENGINEER_RESUME);
  resume.experience[0]!.bullets = [
    'Built "React Redux TypeScript" components', "React Redux JavaScript HTML5", "Unit tested UI flows with Jest and React Testing Library, raising coverage to 80%",
    "Built a React dashboard", "Maintained a Redux store",
  ];
  const text = coverLetterTemplate(resume, UI_ENGINEER_EXTRACTION, copyId, today)[1]!;
  expect(text).toContain("I unit tested UI flows with Jest and React Testing Library, raising coverage to 80%.");
  expect(text).toContain("built a React dashboard");
  expect(text).toContain("maintained a Redux store");
  expect(text).not.toMatch(/Example Labs|co-led|["“”]|resume describes/i);
});

it.each([
  [{ current: true }, "I am pursuing"],
  [{ current: false, end: "2027" }, "I am pursuing"],
  [{ current: false, end: "2026-12-19" }, "I am pursuing"],
  [{ current: false, end: "2026-11" }, "I completed"],
  [{ current: false, end: "2026" }, "I am pursuing"],
  [{ current: false, end: "2025" }, "I completed"],
  [undefined, "My education includes a B.Tech in Computer Science and Engineering at PSG College of Technology."],
  [{ current: false, start: "2022" }, "My education includes a B.Tech in Computer Science and Engineering at PSG College of Technology."],
] as const)("uses only supported education status for %j", (dates, expected) => {
  const resume = ResumeSchema.parse(sampleResume);
  resume.education[0]!.dates = dates;
  expect(coverLetterTemplate(resume, job, copyId, today)[0]).toContain(expected);
});

it("uses past tense for a former job and omits an unknown company and unstated years", () => {
  const resume = ResumeSchema.parse({ ...UI_ENGINEER_RESUME, summary: "" });
  resume.experience[0]!.dates = { current: false, end: "2026-01" };
  resume.experience[0]!.role = "Engineering Manager";
  const [opening] = coverLetterTemplate(resume, { ...job, company: null }, copyId, today);
  expect(opening).toBe("I am applying for the Backend Developer position. I was most recently an Engineering Manager at Example Software Pvt Ltd.");
});

it("varies only the fit paragraph by copy and closes with one sentence", () => {
  const variants = ["1", "2", "3"].map(suffix => coverLetterTemplate(fresher, job, copyId.slice(0, -1) + suffix, today));
  expect(variants.map(p => p[2])).toEqual(expect.arrayContaining([
    "This role calls for Node.js and PostgreSQL, which matches the work I have been doing.",
    "I am interested in this role because it would let me build on my work with Node.js and PostgreSQL.",
    "The focus on Node.js and PostgreSQL matches the work I have been doing, and I would like to continue it.",
  ]));
  expect(new Set(variants.map(p => p.slice(0, 2).join(" "))).size).toBe(1);
  for (const paragraphs of variants) {
    expect(paragraphs[2]).toContain("Node.js and PostgreSQL");
    expect(composeCoverLetter({ paragraphs }, fresher).text.endsWith(
      "I would welcome the chance to discuss how I can contribute. Thank you for your time and consideration.\n\nSincerely,\nAnanya Iyer",
    )).toBe(true);
  }
});

it("names the employer once, preserving the company suffix and the stored entry", () => {
  const resume = ResumeSchema.parse(UI_ENGINEER_RESUME);
  const role = resume.experience[0]!;
  Object.assign(role, { role: "R&D Software Engineer", organization: "Example Pvt. Ltd. Bengaluru", location: "Bengaluru" });
  const paragraphs = coverLetterTemplate(resume, UI_ENGINEER_EXTRACTION, copyId, today);
  expect(paragraphs[0]).toContain("currently an R&D Software Engineer at Example Pvt. Ltd.");
  expect(paragraphs[1]).toMatch(/^In this role, I /);
  expect(paragraphs.join(" ")).not.toContain("Bengaluru");
  expect(role.organization).toBe("Example Pvt. Ltd. Bengaluru");
});

it("names an older employer when the current role has no usable evidence", () => {
  const resume = ResumeSchema.parse(UI_ENGINEER_RESUME);
  const latest = resume.experience[0]!;
  resume.experience = [{ ...latest, bullets: [] }, { ...latest, id: "prior", organization: "Previous Labs",
    dates: { current: false, end: "2022" }, bullets: ["Developed React components."] }];
  expect(coverLetterTemplate(resume, UI_ENGINEER_EXTRACTION, copyId, today)[1]).toMatch(/^At Previous Labs, I /);
});

it("reserves the fourth AI example for earlier employment without lengthening the free template", () => {
  const resume = ResumeSchema.parse(UI_ENGINEER_RESUME);
  const current = resume.experience[0]!;
  resume.experience = [
    { ...current, bullets: ["Develop React components.", "Built React screens.", "Tested React forms.", "Built React pages."] },
    { ...current, id: "older", organization: "Previous Labs", dates: { current: false, end: "2023" },
      bullets: ["Co-led a React migration."] },
  ];
  expect(coverLetterEvidence(resume, UI_ENGINEER_EXTRACTION)).toHaveLength(3);
  expect(coverLetterEvidence(resume, UI_ENGINEER_EXTRACTION, 4)[3]?.label).toBe("Previous Labs");
});
