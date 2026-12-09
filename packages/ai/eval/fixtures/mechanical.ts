import type { ResumeInput } from "@jobtechuko/shared";

/**
 * A fictional non-CS fresher: B.E. Mechanical, percentages (no CGPA),
 * Maharashtra State Board Class X and XII, no internship. Projects, an NPTEL
 * course, a club role and NSS carry the resume. Plain, modest wording.
 */
export const mechanical = {
  schemaVersion: 2,
  personal: {
    fullName: "Rohan Deshmukh",
    headline: "Final-year Mechanical Engineering student",
    email: "rohan.deshmukh@example.com",
    phone: "+919812345670",
    city: "Nashik",
    state: "Maharashtra",
    links: [],
  },
  summary: "Mechanical engineering student interested in design and manufacturing. Familiar with AutoCAD and SolidWorks.",
  education: [
    {
      id: "edu-be",
      level: "undergraduate",
      institution: "Example Institute of Engineering, Nashik",
      degree: "B.E.",
      fieldOfStudy: "Mechanical Engineering",
      boardOrUniversity: "Example State University",
      dates: { start: "2022-08", end: "2026-06" },
      score: { type: "percentage", value: 71.4 },
    },
    {
      id: "edu-12",
      level: "class_12",
      institution: "Example Junior College, Nashik",
      degree: "HSC",
      boardOrUniversity: "Maharashtra State Board",
      dates: { end: "2022" },
      score: { type: "percentage", value: 78.2 },
    },
    {
      id: "edu-10",
      level: "class_10",
      institution: "Example Vidyalaya, Nashik",
      degree: "SSC",
      boardOrUniversity: "Maharashtra State Board",
      dates: { end: "2020" },
      score: { type: "percentage", value: 86.6 },
    },
  ],
  experience: [],
  projects: [
    {
      id: "proj-pump",
      name: "Solar-powered water pump",
      role: "Team member (4 students)",
      description: "Final-year project: a small solar-powered pump for drip irrigation on a college farm plot.",
      techStack: ["SolidWorks", "MS Excel"],
      bullets: [
        "Made the 3D model of the pump frame in SolidWorks.",
        "Calculated the panel size needed for a 0.5 HP motor.",
        "Helped assemble and test the prototype.",
      ],
    },
    {
      id: "proj-kart",
      name: "Go-kart chassis",
      role: "Design team",
      techStack: ["AutoCAD", "ANSYS"],
      bullets: ["Drew the chassis layout in AutoCAD.", "Did a basic static analysis of the frame in ANSYS."],
    },
  ],
  skills: [
    { id: "sk-design", category: "Design & analysis", skills: ["AutoCAD", "SolidWorks", "ANSYS"] },
    { id: "sk-other", category: "Other", skills: ["MS Excel", "Technical drawing"] },
  ],
  certifications: [{ id: "cert-nptel", name: "Fundamentals of Manufacturing Processes", issuer: "NPTEL", date: "2024-10" }],
  positionsOfResponsibility: [
    {
      id: "por-mesa",
      title: "Technical Secretary",
      organization: "Mechanical Engineering Students' Association",
      date: "2025",
      description: "Organised workshops for juniors.",
    },
  ],
  extracurriculars: [{ id: "ec-nss", title: "NSS volunteer", description: "Took part in a village cleanliness drive." }],
  languages: [
    { id: "lang-mr", name: "Marathi", proficiency: "native" },
    { id: "lang-hi", name: "Hindi", proficiency: "fluent" },
    { id: "lang-en", name: "English", proficiency: "professional" },
  ],
} satisfies ResumeInput;
