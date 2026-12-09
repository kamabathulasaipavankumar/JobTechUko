import { ResumeSchema, sampleResume, type Resume, type ResumeInput } from "@jobtechuko/shared";

/**
 * Long resumes for the pagination tests: fictional people, "Example"
 * organizations. Sized so every template gives the same page count
 * (1, 2 and 3 pages), well clear of the page boundaries.
 */

const base = ResumeSchema.parse(sampleResume);

const VERBS = ["Built", "Designed", "Wrote", "Tested", "Documented", "Reviewed", "Deployed", "Fixed"];
const WORK = [
  "REST endpoints in Node.js and Express for the attendance module, with input validation and error handling",
  "a PostgreSQL schema for hostel room allocation, with indexes for the three most frequent queries",
  "unit tests in Jest for the payment reconciliation service and raised branch coverage on the core paths",
  "a React dashboard that lists pending approvals with filters for department, semester and status",
  "the onboarding guide for new interns, covering local setup, coding conventions and the review process",
  "pull requests from two teammates every week and left comments on naming, tests and edge cases",
  "the service to a staging server with Docker Compose and wrote the rollback steps for the team",
  "a date-parsing bug that showed exam dates a day early for students outside India",
];
const bullet = (i: number, j: number) => `${VERBS[(i + j) % VERBS.length]} ${WORK[(i * 3 + j) % WORK.length]}.`;

function experience(count: number, bullets: number): NonNullable<ResumeInput["experience"]> {
  return Array.from({ length: count }, (_, i) => ({
    id: `exp-long-${i}`,
    type: "internship" as const,
    role: ["Backend Developer Intern", "Software Engineering Intern", "Web Developer Intern", "Data Intern", "QA Intern"][i % 5]!,
    organization: `Example Technologies ${i + 1} Pvt. Ltd.`,
    location: ["Bengaluru", "Pune", "Hyderabad", "Chennai", "Noida"][i % 5],
    remote: false,
    dates: { start: `202${4 - (i % 3)}-0${(i % 6) + 1}`, end: `202${4 - (i % 3)}-0${(i % 6) + 3}` },
    bullets: Array.from({ length: bullets }, (_, j) => bullet(i, j)),
  }));
}

function projects(count: number, bullets: number): NonNullable<ResumeInput["projects"]> {
  return Array.from({ length: count }, (_, i) => ({
    id: `proj-long-${i}`,
    name: ["HostelDesk", "ExamPlanner", "CanteenQueue", "LabBook", "AlumniLink", "BusTracker"][i % 6]!,
    description: "A web app for students and staff of an example college, built as a semester project with two classmates.",
    techStack: ["Next.js", "PostgreSQL", "Tailwind CSS"],
    links: [],
    bullets: Array.from({ length: bullets }, (_, j) => bullet(i + 2, j)),
  }));
}

const highlights = (prefix: string, count: number) =>
  Array.from({ length: count }, (_, i) => ({
    id: `${prefix}-${i}`,
    title: `${["Winner", "Finalist", "Volunteer", "Coordinator"][i % 4]} — Example Event ${i + 1}`,
    organization: "Example College",
    date: `202${3 + (i % 3)}`,
    description: "Worked with a team of four over two days and presented the result to a panel of faculty members.",
  }));

const certifications = (count: number): NonNullable<ResumeInput["certifications"]> =>
  Array.from({ length: count }, (_, i) => ({
    id: `cert-long-${i}`,
    name: ["Programming in Java", "Database Management System", "Cloud Computing", "Data Structures"][i % 4]!,
    issuer: i % 2 ? "Coursera" : "NPTEL",
    date: `2024-0${(i % 9) + 1}`,
  }));

/** One page: the shared sample. */
export const onePageResume: Resume = base;

/** About one and a half pages. */
export const twoPageResume: Resume = ResumeSchema.parse({
  ...base,
  personal: { ...base.personal, fullName: "Rahul Verma" },
  experience: experience(3, 5),
  projects: projects(3, 4),
  certifications: certifications(3),
  achievements: highlights("ach", 2),
});

/** About two and a half pages. */
export const threePageResume: Resume = ResumeSchema.parse({
  ...base,
  personal: { ...base.personal, fullName: "Meera Pillai" },
  experience: experience(5, 7),
  projects: projects(5, 5),
  certifications: certifications(4),
  achievements: highlights("ach", 3),
  positionsOfResponsibility: highlights("por", 3),
  extracurriculars: highlights("extra", 2),
});
