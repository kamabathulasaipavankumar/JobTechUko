import { describe, expect, it } from "vitest";
import { sampleResume } from "../fixtures/sample-resume";
import { ResumeSchema, type Resume } from "../schemas/resume";
import type { JobExtraction } from "../tailoring/job";
import { checkSubject, filterEmailLines } from "./filter";
import { templateLines } from "./template";

const resume = ResumeSchema.parse(sampleResume);
const job: JobExtraction = {
  isJobDescription: true,
  role: "Backend Developer",
  company: "Example Systems Pvt Ltd",
  location: "Bengaluru",
  seniority: "junior",
  mustHave: ["Node.js", "SQL", "Git", "Kubernetes", "stakeholder management"],
  niceToHave: ["Docker"],
  responsibilities: [],
  keywords: [],
};
const GOOD = [
  "I am applying for the Backend Developer role at Example Systems Pvt Ltd.",
  "I am pursuing B.Tech in Computer Science and Engineering at PSG College of Technology.",
  "During my internship at Example Fintech Pvt. Ltd., I built REST endpoints in Node.js and Express.",
  "I also built CampusConnect, a placement-cell portal, with Next.js and Supabase.",
];
const one = (line: string, r: Resume = resume) => filterEmailLines(r, [line], job);

describe("filterEmailLines: only what the resume says", () => {
  it("keeps sentences the resume and the job support", () => {
    const result = filterEmailLines(resume, GOOD, job);
    expect(result).toMatchObject({ lines: GOOD, dropped: [], cut: 0, enough: true });
  });

  it.each([
    ["I built 17 REST endpoints in Node.js.", "neverInvent"], // a number the resume doesn't have
    ["I have 2 years of experience with Node.js.", "neverInvent"], // a years claim
    ["I also worked with Docker and Kubernetes clusters.", "neverInvent"], // tools only the job post has
    ["I have extensive experience with Node.js.", "praise"],
    ["I am a passionate and hard-working developer.", "cliche"],
    ["I would love to join your esteemed organisation.", "cliche"],
    ["I improved query speed by [X]%.", "placeholder"],
    ["You can reach me at ananya.iyer@example.com.", "contact"],
    ["My code is on github.com/example.", "contact"],
    ["Call me on +91 98765 43210.", "contact"],
    ["Please find my resume attached.", "closing"],
    ["Regards, Ananya", "closing"],
    ["Dear Sir/Madam,", "closing"],
  ] as const)("drops %j (%s)", (line, reason) => {
    const result = one(line);
    expect(result.lines).toEqual([]);
    expect(result.dropped[0]?.reason).toBe(reason);
  });

  it("drops a job-post skill the resume never mentions", () => {
    const result = one("I enjoy stakeholder management in my projects.");
    expect(result.lines).toEqual([]);
    expect(["jdSkill", "neverInvent"]).toContain(result.dropped[0]?.reason);
  });

  it("cuts an outcome the resume doesn't state and keeps the rest", () => {
    const result = one("I built REST endpoints in Node.js for a UPI reconciliation dashboard, improving dashboard performance.");
    expect(result.lines).toEqual(["I built REST endpoints in Node.js for a UPI reconciliation dashboard."]);
    expect(result.cut).toBe(1);
  });

  it("allows the job's role, company and place, but never a number through them", () => {
    expect(one("I would like to work with your team in Bengaluru.").lines).toHaveLength(1);
    expect(one("I am applying for the Backend Developer role at Example Systems Pvt Ltd for 2027.").lines).toEqual([]);
  });

  it("needs at least three sentences, keeps at most five, and removes repeats", () => {
    expect(filterEmailLines(resume, GOOD.slice(0, 2), job).enough).toBe(false);
    const many = filterEmailLines(resume, [...GOOD, GOOD[0]!, "I know TypeScript, Java and Python.", "I also know SQL and Git."], job);
    expect(many.lines).toHaveLength(5);
    expect(new Set(many.lines).size).toBe(5);
  });

  it("drops a leadership verb the resume doesn't use anywhere (like a summary rewrite)", () => {
    // Without the "Technical Lead" position and the project's "placement drives" (which the
    // shared verb check reads as "drives": a known gap, see the Phase 1 notes).
    const noLead = ResumeSchema.parse({
      ...sampleResume,
      positionsOfResponsibility: [],
      projects: [{ ...sampleResume.projects[0], description: "Placement-cell portal for student applications." }],
    });
    for (const line of ["I spearheaded the UPI reconciliation dashboard.", "I led the backend work for CampusConnect."]) {
      expect(one(line, noLead).dropped[0]?.reason, line).toBe("inflation");
    }
    // The sample resume has a "Technical Lead" position, which allows it (the summary rule).
    expect(one("I led the backend work for CampusConnect.").lines).toHaveLength(1);
  });
});

describe("checkSubject: a subject the model proposed", () => {
  it("accepts one clean line that names the role", () => {
    expect(checkSubject(resume, "Application for Backend Developer role - Ananya Iyer", job)).toBe("Application for Backend Developer role - Ananya Iyer");
  });
  it.each([
    "Application - Ananya Iyer", // no role
    "Backend Developer - 5 years experience", // invented number
    "Passionate Backend Developer ready to join", // cliché
    "Backend Developer [role]", // placeholder
    "Backend Developer", // too short to be useful
  ])("refuses %j", (subject) => {
    expect(checkSubject(resume, subject, job)).toBeNull();
  });
  it("cleans line breaks, and refuses what an injected header leaves behind", () => {
    expect(checkSubject(resume, "Application for Backend Developer\n- Ananya Iyer", job)).toBe("Application for Backend Developer - Ananya Iyer");
    expect(checkSubject(resume, "Application for Backend Developer\nBcc: attacker@evil.example", job)).toBeNull();
  });
});

describe("the free template", () => {
  const now = new Date("2026-12-17T10:00:00+05:30");

  it("always passes the filter (it only uses the resume and the job's role and company)", () => {
    const lines = templateLines(resume, job, now);
    expect(lines[0]).toBe("I am applying for the Backend Developer role at Example Systems Pvt Ltd.");
    expect(filterEmailLines(resume, lines, job)).toMatchObject({ lines, dropped: [], enough: true });
  });

  it("uses the right tense and falls back to a project, and to 'the open role'", () => {
    const studying = ResumeSchema.parse({
      ...sampleResume,
      experience: [],
      education: [{ ...sampleResume.education[0], dates: { start: "2023-08", end: "2027-05" } }],
    });
    const lines = templateLines(studying, { role: null, company: null }, now);
    expect(lines).toEqual([
      "I am applying for the open role.",
      "I am pursuing B.Tech in Computer Science and Engineering at PSG College of Technology.",
      "My skills include TypeScript, Java, Python, SQL and Node.js.",
      "One of my projects is CampusConnect.",
      "I would be glad to discuss how my skills match this role.",
    ]);
    expect(filterEmailLines(studying, lines, null).dropped).toEqual([]);
    expect(templateLines(resume, job, now)[1]).toBe("I completed B.Tech in Computer Science and Engineering at PSG College of Technology.");
  });
});
