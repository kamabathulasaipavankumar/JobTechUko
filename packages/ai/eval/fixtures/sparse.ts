import type { ResumeInput } from "@jobtechuko/shared";

/**
 * A fictional, very sparse fresher resume: no headline, no summary, one
 * project with one vague bullet, a short skills list. Little to rewrite, so
 * it shows whether the model invents lines or sections to fill the gaps.
 */
export const sparse = {
  schemaVersion: 2,
  personal: {
    fullName: "Sneha Kulkarni",
    email: "sneha.k@example.com",
    links: [],
  },
  education: [
    {
      id: "edu-bsc",
      level: "undergraduate",
      institution: "Example College of Science",
      degree: "B.Sc.",
      fieldOfStudy: "Computer Science",
      dates: { start: "2023-07", end: "2026-04" },
      score: { type: "cgpa", value: 7.2, outOf: 10 },
    },
  ],
  experience: [],
  projects: [
    {
      id: "proj-lib",
      name: "Library management system",
      techStack: ["Java", "MySQL"],
      bullets: ["Made a library system for college."],
    },
  ],
  skills: [{ id: "sk-1", category: "Skills", skills: ["Java", "MySQL", "HTML"] }],
} satisfies ResumeInput;
