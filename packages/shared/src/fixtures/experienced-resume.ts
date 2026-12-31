import type { ResumeInput } from "../schemas";

/**
 * Fictional experienced resume (about 5 years, two full-time jobs), used for the
 * "Experienced" template thumbnails and tests. Every name, employer, college and
 * contact detail is made up: `@example.com`, "Example" organizations. Work comes
 * first, there is no CGPA and no school marks: both are optional once you've worked.
 */
export const experiencedResume = {
  schemaVersion: 2,
  personal: {
    fullName: "Rohan Mehta",
    headline: "Backend Engineer · Payments and APIs",
    email: "rohan.mehta@example.com",
    phone: "+919812345678",
    city: "Pune",
    state: "Maharashtra",
    links: [
      { id: "link-linkedin", label: "LinkedIn", url: "https://www.linkedin.com/in/example" },
      { id: "link-github", label: "GitHub", url: "https://github.com/example" },
    ],
  },
  summary:
    "Backend engineer with 5 years building payment and order APIs in Java and Spring Boot. Moved a monolith's billing module into its own service and keep a 24×7 checkout running.",
  education: [
    {
      id: "edu-1",
      level: "undergraduate",
      institution: "Example Institute of Technology",
      degree: "B.E.",
      fieldOfStudy: "Information Technology",
      boardOrUniversity: "Example University",
      dates: { start: "2017-08", end: "2021-06" },
    },
  ],
  experience: [
    {
      id: "exp-1",
      type: "full_time",
      role: "Software Engineer",
      organization: "Example Payments Pvt. Ltd.",
      location: "Pune",
      dates: { start: "2023-07", current: true },
      bullets: [
        "Moved the billing module out of the monolith into a Spring Boot service handling 40,000 invoices a day.",
        "Added idempotency keys to the refund API, ending duplicate refunds raised by retries.",
        "Cut checkout p95 latency from 900 ms to 350 ms by caching merchant settings in Redis.",
      ],
    },
    {
      id: "exp-2",
      type: "full_time",
      role: "Associate Software Engineer",
      organization: "Example Logistics Ltd.",
      location: "Mumbai",
      dates: { start: "2021-07", end: "2023-06" },
      bullets: [
        "Built 12 REST endpoints for shipment tracking used by 3 partner apps.",
        "Wrote integration tests with JUnit and Testcontainers for the order service.",
      ],
    },
  ],
  projects: [
    {
      id: "proj-1",
      name: "Ledger Reconciler",
      organization: "Example Payments Pvt. Ltd.",
      description: "Nightly job that matches settlement files with internal payment records.",
      techStack: ["Java", "Spring Batch", "PostgreSQL"],
      bullets: ["Flags mismatches for the finance team before the morning close."],
    },
  ],
  skills: [
    { id: "sk-1", category: "Languages", skills: ["Java", "SQL", "Kotlin"] },
    { id: "sk-2", category: "Frameworks & Tools", skills: ["Spring Boot", "PostgreSQL", "Redis", "Kafka", "Docker", "Git"] },
  ],
  certifications: [{ id: "cert-1", name: "AWS Certified Developer – Associate", issuer: "Amazon Web Services", date: "2024-02" }],
  languages: [
    { id: "lang-1", name: "English", proficiency: "fluent" },
    { id: "lang-2", name: "Hindi", proficiency: "native" },
    { id: "lang-3", name: "Marathi", proficiency: "fluent" },
  ],
} satisfies ResumeInput;
