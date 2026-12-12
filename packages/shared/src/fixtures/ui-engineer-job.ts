import type { ResumeInput } from "../schemas/resume";
import type { JobExtraction } from "../tailoring/job";

/**
 * A synthetic tailoring case (Step 2.5): a UI Engineer job (React / Redux,
 * TypeScript, Jest / React Testing Library, REST, accessibility) and a
 * fictional frontend engineer with about three years of work. Modelled on a
 * real test where the matcher and the filter went wrong; every name, company,
 * college and number here is made up, and the JD text is written from scratch.
 * Used by the unit tests and the tailoring eval.
 */

/** The job description, as a student would paste it. */
export const UI_ENGINEER_JD = `UI Engineer
Example Systems Pvt Ltd, Bengaluru

About the role
We are looking for a UI Engineer to build responsive, accessible web interfaces for our IT management products. You will work in an Agile team with designers and backend engineers, take part in code reviews and pair programming, and help us keep improving how we build software.

Responsibilities
- Build responsive and accessible UI components with React and Redux
- Drive TypeScript adoption across our frontend codebase
- Write unit tests with Jest and React Testing Library
- Integrate REST APIs and handle loading and error states
- Improve page performance through performance optimization and profiling
- Build dashboards with data visualization libraries (AmCharts, D3.js)

Requirements
- 2+ years of frontend development experience
- Strong JavaScript, TypeScript, HTML5 and CSS3/SCSS
- React, Redux and REST APIs
- Jest and React Testing Library
- Accessibility (WCAG) and responsive design
- NPM/Yarn and CI tools such as Jenkins / GitHub Actions / Azure DevOps
- B.Tech / B.E. in Computer Science or a related field

Nice to have
- Webpack and Storybook
- Experience with data visualization libraries (AmCharts, D3.js)

Who you are
A growth mindset, comfortable giving and receiving feedback, and keen on continuous improvement.`;

/**
 * What the extraction model returned for a JD like this one, defects included:
 * grouped terms ("CSS3/SCSS", "data visualization libraries (AmCharts, D3.js)"),
 * an experience requirement listed as a skill, ways of working mixed in with
 * skills, and a phrase the JD never says ("feedback orientation").
 */
export const UI_ENGINEER_EXTRACTION: JobExtraction = {
  isJobDescription: true,
  role: "UI Engineer",
  company: "Example Systems Pvt Ltd",
  seniority: "junior",
  mustHave: [
    "React",
    "Redux",
    "TypeScript",
    "JavaScript",
    "HTML5",
    "CSS3/SCSS",
    "REST APIs",
    "Jest",
    "React Testing Library",
    "2+ years frontend development",
    "accessibility",
  ],
  keywords: [
    "responsive design",
    "performance optimization",
    "unit testing",
    "NPM/Yarn",
    "Jenkins / GitHub Actions / Azure DevOps",
    "code reviews",
    "pair programming",
    "growth mindset",
    "continuous improvement",
    "feedback orientation",
    "Agile",
  ],
  niceToHave: ["data visualization libraries (AmCharts, D3.js)", "Webpack", "Storybook", "B.Tech / B.E. in Computer Science"],
  responsibilities: [
    "Build responsive and accessible UI components with React and Redux",
    "Drive TypeScript adoption across the frontend codebase",
    "Write unit tests with Jest and React Testing Library",
    "Integrate REST APIs and handle loading and error states",
  ],
};

/** When the fixture's numbers were computed (the experience total depends on today). */
export const UI_ENGINEER_NOW = new Date("2026-12-11T00:00:00+05:30");

/** A fictional frontend engineer: 2 years 11 months at work, a 6-month internship, B.Tech CSE. */
export const UI_ENGINEER_RESUME: ResumeInput = {
  schemaVersion: 2,
  meta: { templateId: "classic" },
  personal: {
    fullName: "Aarav Example",
    email: "aarav@example.com",
    headline: "Frontend Engineer",
    links: [],
  },
  summary: "Frontend engineer with about 3 years of experience building web apps for internal teams and customers.",
  skills: [
    { id: "sk-lang", category: "Languages", skills: ["HTML5", "CSS3", "JavaScript", "TypeScript"] },
    { id: "sk-fw", category: "Frameworks", skills: ["Material UI", "Redux", "React"] },
    { id: "sk-tools", category: "Tools", skills: ["Git", "Yarn", "npm", "Webpack", "Jest", "React Testing Library", "GitHub Actions"] },
  ],
  experience: [
    {
      id: "exp-work",
      type: "full_time",
      role: "Software Engineer",
      organization: "Example Software Pvt Ltd",
      dates: { start: "2024-01", current: true },
      bullets: [
        "Built reusable React components with Redux for an internal support dashboard used by 40 agents",
        "Integrated REST APIs for billing and user management screens",
        "Made the customer portal accessible to screen-reader users by fixing keyboard navigation and ARIA labels",
        "Optimized page load performance by code-splitting routes with Webpack",
        "Unit tested UI flows with Jest and React Testing Library, raising coverage to 80%",
        "Led the migration of 30 JavaScript modules to TypeScript",
      ],
    },
    {
      id: "exp-intern",
      type: "internship",
      role: "Frontend Intern",
      organization: "Example Labs",
      dates: { start: "2023-06", end: "2023-11" },
      bullets: ["Built responsive landing pages with HTML5, CSS3 and JavaScript"],
    },
  ],
  projects: [
    {
      id: "proj-budget",
      name: "Budget Planner",
      description: "A personal budget app with monthly charts.",
      techStack: ["React", "Chart.js"],
      bullets: ["Built a responsive budget planner with React and Chart.js charts"],
      links: [],
    },
  ],
  education: [
    {
      id: "edu-btech",
      level: "undergraduate",
      institution: "Example Institute of Technology",
      degree: "B.Tech",
      fieldOfStudy: "Computer Science and Engineering",
      dates: { start: "2019", end: "2023" },
      score: { type: "cgpa", value: 8.1, outOf: 10 },
      highlights: [],
    },
  ],
  certifications: [],
  achievements: [],
  positionsOfResponsibility: [],
  extracurriculars: [],
  languages: [],
};
