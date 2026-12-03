import type { ResumeInput } from "../schemas";

/** Realistic fresher resume, used for demos, tests and template previews. */
export const sampleResume = {
  schemaVersion: 2,
  personal: {
    fullName: "Ananya Iyer",
    headline: "Final-year B.Tech CSE student · Aspiring backend developer",
    email: "ananya.iyer@example.com",
    phone: "+919876543210",
    city: "Coimbatore",
    state: "Tamil Nadu",
    links: [
      { id: "link-github", label: "GitHub", url: "https://github.com/example" },
      { id: "link-linkedin", label: "LinkedIn", url: "https://www.linkedin.com/in/example" },
    ],
  },
  summary:
    "Computer Science undergraduate with internship experience building REST APIs in Node.js and a strong foundation in data structures and databases.",
  education: [
    {
      id: "edu-1",
      level: "undergraduate",
      institution: "PSG College of Technology",
      degree: "B.Tech",
      fieldOfStudy: "Computer Science and Engineering",
      boardOrUniversity: "Anna University",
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
      role: "Backend Developer Intern",
      organization: "Example Fintech Pvt. Ltd.",
      location: "Bengaluru",
      dates: { start: "2025-05", end: "2025-07" },
      bullets: [
        "Built 6 REST endpoints in Node.js/Express for a UPI reconciliation dashboard.",
        "Cut a slow report query from 4s to 300ms by adding PostgreSQL indexes.",
      ],
    },
  ],
  projects: [
    {
      id: "proj-1",
      name: "CampusConnect",
      description: "Placement-cell portal for tracking drives and student applications.",
      techStack: ["Next.js", "Supabase", "Tailwind CSS"],
      bullets: ["Used by 400+ students across two batches."],
    },
  ],
  skills: [
    { id: "sk-1", category: "Languages", skills: ["TypeScript", "Java", "Python", "SQL"] },
    { id: "sk-2", category: "Frameworks & Tools", skills: ["Node.js", "Next.js", "PostgreSQL", "Git"] },
  ],
  certifications: [{ id: "cert-1", name: "Programming in Java", issuer: "NPTEL", date: "2024-04" }],
  positionsOfResponsibility: [
    { id: "por-1", title: "Technical Lead", organization: "Coding Club", date: "2025" },
  ],
  languages: [
    { id: "lang-1", name: "English", proficiency: "fluent" },
    { id: "lang-2", name: "Tamil", proficiency: "native" },
  ],
} satisfies ResumeInput;
