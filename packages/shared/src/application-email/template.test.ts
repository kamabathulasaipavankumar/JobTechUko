import { describe, expect, it } from "vitest";
import { sampleResume } from "../fixtures/sample-resume";
import { ResumeSchema, type ResumeInput } from "../schemas/resume";
import type { JobExtraction } from "../tailoring/job";
import { filterEmailLines } from "./filter";
import { employerName, indefiniteArticle, isExperienced, newestFirst, statedYears, templateLines } from "./template";

const NOW = new Date("2026-12-17T10:00:00.000Z");
const fresher = ResumeSchema.parse(sampleResume);

/** A fictional Front-End Developer with 2.5+ years (Example companies only). */
const experiencedInput: ResumeInput = {
  ...sampleResume,
  personal: { ...sampleResume.personal, headline: "Front-End Developer" },
  summary: "Front-End Developer with 2.5+ years of experience building React apps for e-commerce teams.",
  experience: [
    // Oldest first on purpose: the template orders them itself.
    {
      id: "exp-intern",
      type: "internship",
      role: "Web Intern",
      organization: "Example Labs",
      dates: { start: "2022-01", end: "2022-06", current: false },
      bullets: ["Fixed layout bugs in HTML and CSS pages."],
    },
    {
      id: "exp-junior",
      type: "full_time",
      role: "Junior Web Developer",
      organization: "Example Web Studio",
      dates: { start: "2022-07", end: "2024-03", current: false },
      bullets: ["Built responsive pages with HTML, CSS and JavaScript for client sites."],
    },
    {
      id: "exp-current",
      type: "full_time",
      role: "Front-End Developer",
      organization: "Example Digital Pvt Ltd",
      dates: { start: "2024-04", current: true },
      bullets: ["Built reusable React components in TypeScript for the checkout flow.", "Wrote unit tests with Jest for the cart."],
    },
  ],
};
const experienced = ResumeSchema.parse(experiencedInput);
const apple: JobExtraction = {
  isJobDescription: true,
  role: "Senior Frontend Engineer",
  company: "Apple",
  seniority: "mid",
  mustHave: ["React", "TypeScript", "JavaScript", "Jest"],
  niceToHave: ["GraphQL"],
  responsibilities: [],
  keywords: [],
};

describe("templateLines: a fresher (no work beyond internships) keeps the current output", () => {
  it("role, degree, skills, the internship, the closing", () => {
    expect(isExperienced(fresher)).toBe(false);
    expect(templateLines(fresher, { role: "Backend Developer", company: "Example Systems Pvt Ltd" }, NOW)).toEqual([
      "I am applying for the Backend Developer role at Example Systems Pvt Ltd.",
      "I completed B.Tech in Computer Science and Engineering at PSG College of Technology.",
      "My skills include TypeScript, Java, Python, SQL and Node.js.",
      // One full stop after "Pvt. Ltd." (it used to print "Ltd..").
      "I worked as Backend Developer Intern at Example Fintech Pvt. Ltd.",
      "I would be glad to discuss how my skills match this role.",
    ]);
  });
});

describe("templateLines: an experienced candidate", () => {
  const lines = templateLines(experienced, apple, NOW);

  it("leads with the latest role and the years the resume states, then the roles newest first; no degree", () => {
    expect(isExperienced(experienced)).toBe(true);
    expect(lines).toEqual([
      "I am a Front-End Developer with 2.5+ years of experience, and I am applying for the Senior Frontend Engineer role at Apple.",
      "I currently work as Front-End Developer at Example Digital Pvt Ltd, and before that as Junior Web Developer at Example Web Studio.",
      "At Example Digital Pvt Ltd, I worked with React and TypeScript.",
      "At Example Web Studio, I worked with JavaScript.",
      "I would be glad to discuss how my experience matches this role.",
    ]);
    expect(lines.join(" ")).not.toMatch(/B\.Tech|PSG|degree/);
  });

  it("names at most 2 of the job's terms per sentence, each from a real bullet of that entry, as the bullet writes them", () => {
    for (const line of lines.filter((l) => l.startsWith("At "))) {
      const [, org, terms] = /^At (.+?), I worked with (.+)\.$/.exec(line)!;
      const names = terms!.split(" and ");
      expect(names.length).toBeLessThanOrEqual(2);
      const entry = experienced.experience.find((e) => e.organization === org)!;
      expect(names.every((n) => entry.bullets.some((b) => b.includes(n)))).toBe(true);
    }
    expect(lines.join(" ")).not.toContain("GraphQL"); // a job term the resume never shows
  });

  it("passes the email filter (never-invent and the honesty checks) as it is", () => {
    const filtered = filterEmailLines(experienced, lines, apple);
    expect(filtered.dropped).toEqual([]);
    expect(filtered.lines).toEqual(lines);
  });

  it("no years stated: no years, never computed from the dates", () => {
    const noYears = ResumeSchema.parse({ ...experiencedInput, summary: "Front-End Developer building React apps." });
    expect(statedYears(noYears)).toBeNull();
    const [opening] = templateLines(noYears, apple, NOW);
    expect(opening).toBe("I am applying for the Senior Frontend Engineer role at Apple.");
    expect(templateLines(noYears, apple, NOW).join(" ")).not.toMatch(/\byears?\b/);
  });

  it("years only from an experience claim ('3 years of B.Tech' isn't one)", () => {
    expect(statedYears(ResumeSchema.parse({ ...experiencedInput, summary: "Completed 4 years of B.Tech." }))).toBeNull();
    expect(statedYears(ResumeSchema.parse({ ...experiencedInput, summary: "Over 3 years of professional experience." }))).toBe("Over 3 years");
  });

  it("the latest role is always there; an internship only fills a free slot", () => {
    const oneJob = ResumeSchema.parse({ ...experiencedInput, experience: experiencedInput.experience!.filter((e) => e.id !== "exp-junior") });
    expect(templateLines(oneJob, apple, NOW)[1]).toBe(
      "I currently work as Front-End Developer at Example Digital Pvt Ltd, and before that as Web Intern at Example Labs.",
    );
  });

  it("newestFirst: current first, then by end date; undated last in resume order", () => {
    const order = newestFirst([
      ...experienced.experience,
      { ...experienced.experience[0]!, id: "undated", dates: undefined },
    ]).map((e) => e.id);
    expect(order).toEqual(["exp-current", "exp-junior", "exp-intern", "undated"]);
  });
});

it.each([
  ["R&D Software Engineer", "an"], ["SDE", "an"], ["MBA", "an"], ["M.Tech", "an"],
  ["UI engineer", "a"], ["UX designer", "a"], ["HR manager", "an"], ["University graduate", "a"],
  ["Engineering Manager", "an"], ["Software Engineer", "a"], ["European analyst", "a"],
])("chooses the spoken article for %s", (title, expected) => {
  expect(indefiniteArticle(title)).toBe(expected);
});

it.each([
  ["Example Pvt. Ltd. Bengaluru", "Bengaluru", "Example Pvt. Ltd."],
  ["Example, Bengaluru", "bengaluru", "Example"],
  ["Example Bengaluru", "Delhi", "Example Bengaluru"],
  ["Example Bengaluru", "", "Example Bengaluru"],
  ["Bengaluru", "Bengaluru", "Bengaluru"],
  ["Newtown", "town", "Newtown"],
])("only drops a separate matching suffix in %s", (organization, location, expected) => {
  expect(employerName({ organization, location })).toBe(expected);
});

it("uses the spoken initial and removes the duplicate city throughout email text", () => {
  const resume = ResumeSchema.parse(experiencedInput);
  Object.assign(resume.experience[2]!, { role: "R&D Software Engineer", organization: "Example Digital Pvt. Ltd. Bengaluru", location: "Bengaluru" });
  const text = templateLines(resume, apple, NOW).join(" ");
  expect(text).toContain("I am an R&D Software Engineer");
  expect(text).toContain("at Example Digital Pvt. Ltd.");
  expect(text).not.toContain("Bengaluru");
});
