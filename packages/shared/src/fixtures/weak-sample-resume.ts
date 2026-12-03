import type { ResumeInput } from "../schemas";

/**
 * The "before" version of `sampleResume`: same person, typical first-draft
 * mistakes (no headline, vague duty-style bullets, no numbers, thin skills).
 * Used for the landing-page before/after comparison. Must stay schema-valid.
 */
export const weakSampleResume = {
  schemaVersion: 2,
  personal: {
    fullName: "Ananya Iyer",
    email: "ananya.iyer@example.com",
    phone: "+919876543210",
    city: "Coimbatore",
    links: [],
  },
  summary: "Hardworking and passionate student looking for a good opportunity to grow.",
  education: [
    {
      id: "edu-1",
      level: "undergraduate",
      institution: "PSG College of Technology",
      degree: "B.Tech",
      fieldOfStudy: "CSE",
      dates: { start: "2022-08", end: "2026-05" },
      score: { type: "cgpa", value: 8.6 },
    },
    {
      id: "edu-2",
      level: "class_12",
      institution: "Kendriya Vidyalaya, Coimbatore",
      boardOrUniversity: "CBSE",
      dates: { end: "2022" },
      score: { type: "percentage", value: 92.4 },
    },
  ],
  experience: [
    {
      id: "exp-1",
      type: "internship",
      role: "Intern",
      organization: "Example Fintech Pvt. Ltd.",
      dates: { start: "2025-05", end: "2025-07" },
      bullets: ["Worked on backend tasks.", "Responsible for fixing bugs and attending meetings."],
    },
  ],
  projects: [
    {
      id: "proj-1",
      name: "CampusConnect",
      description: "Made a website for the college.",
      techStack: [],
      bullets: [],
    },
  ],
  skills: [{ id: "sk-1", category: "Skills", skills: ["MS Office", "Teamwork", "Java"] }],
  languages: [{ id: "lang-1", name: "English" }],
} satisfies ResumeInput;
