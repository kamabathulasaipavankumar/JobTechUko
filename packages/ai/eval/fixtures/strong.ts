import type { ResumeInput } from "@jobtechuko/shared";

/**
 * A fictional strong fresher: two internships and projects with real metrics,
 * a hackathon win, CBSE Class X/XII. Already good, so it shows whether the
 * model keeps the numbers and names (never-drop) and how much it still changes.
 */
export const strong = {
  schemaVersion: 2,
  personal: {
    fullName: "Arjun Menon",
    headline: "Final-year B.Tech ECE student · Backend and data engineering",
    email: "arjun.menon@example.com",
    phone: "+919898989898",
    city: "Kochi",
    state: "Kerala",
    links: [{ id: "link-gh", label: "GitHub", url: "https://github.com/example-arjun" }],
  },
  summary:
    "ECE undergraduate with two backend internships. Cut API latency by 70% at Example Payments and built data pipelines in Python and Apache Airflow.",
  education: [
    {
      id: "edu-btech",
      level: "undergraduate",
      institution: "Example Institute of Technology, Kochi",
      degree: "B.Tech",
      fieldOfStudy: "Electronics and Communication Engineering",
      boardOrUniversity: "Example Technological University",
      dates: { start: "2022-08", end: "2026-05" },
      score: { type: "cgpa", value: 9.1, outOf: 10 },
    },
    {
      id: "edu-12",
      level: "class_12",
      institution: "Example Public School, Kochi",
      boardOrUniversity: "CBSE",
      dates: { end: "2022" },
      score: { type: "percentage", value: 95.2 },
    },
    {
      id: "edu-10",
      level: "class_10",
      institution: "Example Public School, Kochi",
      boardOrUniversity: "CBSE",
      dates: { end: "2020" },
      score: { type: "percentage", value: 96.8 },
    },
  ],
  experience: [
    {
      id: "exp-pay",
      type: "internship",
      role: "Backend Engineering Intern",
      organization: "Example Payments Pvt. Ltd.",
      location: "Bengaluru",
      dates: { start: "2025-05", end: "2025-07" },
      bullets: [
        "Reduced p95 latency of the refunds API from 820 ms to 240 ms by adding Redis caching.",
        "Wrote 45 integration tests in Jest, raising coverage of the refunds service from 52% to 81%.",
        "Migrated 3 cron jobs to a Kafka consumer, removing a 15-minute delay in refund status updates.",
      ],
    },
    {
      id: "exp-data",
      type: "internship",
      role: "Data Engineering Intern",
      organization: "Example Analytics LLP",
      dates: { start: "2024-12", end: "2025-02" },
      bullets: [
        "Built 4 Apache Airflow DAGs that load 2 million rows a day from PostgreSQL into BigQuery.",
        "Automated a weekly sales report in Python, saving the ops team about 6 hours a week.",
      ],
    },
  ],
  projects: [
    {
      id: "proj-iot",
      name: "SmartMeter",
      description: "Energy meter that streams readings from an ESP32 to a dashboard.",
      techStack: ["ESP32", "MQTT", "Python", "Grafana"],
      bullets: [
        "Streamed readings from 12 meters every 5 seconds over MQTT.",
        "Detected abnormal consumption with a z-score rule, flagging 9 faults in a 30-day hostel trial.",
      ],
    },
  ],
  skills: [
    { id: "sk-lang", category: "Languages", skills: ["Python", "TypeScript", "SQL", "C"] },
    { id: "sk-tools", category: "Tools", skills: ["Node.js", "PostgreSQL", "Redis", "Kafka", "Apache Airflow", "Jest", "Docker"] },
  ],
  certifications: [{ id: "cert-gcp", name: "Associate Cloud Engineer", issuer: "Google Cloud", date: "2025-03" }],
  achievements: [
    {
      id: "ach-hack",
      title: "Winner, Example Smart City Hackathon",
      date: "2024-09",
      description: "First of 120 teams with SmartMeter.",
    },
  ],
  positionsOfResponsibility: [
    { id: "por-ieee", title: "Chair", organization: "IEEE Student Branch", date: "2025", description: "Ran 6 workshops for 300+ students." },
  ],
  languages: [
    { id: "lang-ml", name: "Malayalam", proficiency: "native" },
    { id: "lang-en", name: "English", proficiency: "fluent" },
  ],
} satisfies ResumeInput;
