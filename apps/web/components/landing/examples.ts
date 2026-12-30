import { sampleResume, type ResumeInput } from "@jobtechuko/shared";

export type LandingExample = {
  id: string;
  label: string;
  caption: string;
  before: ResumeInput;
  after: ResumeInput;
};

/**
 * Landing before/after pairs. Writing comparisons, not AI responses: in every
 * section "before" states the same facts as "after", written poorly. "After"
 * adds nothing "before" lacks (unit-tested). Keep the scoring fixtures
 * (`weakSampleResume`) independent: they're meant to differ in facts.
 */

const ananyaBefore = {
  ...sampleResume,
  personal: {
    ...sampleResume.personal,
    headline: "B.Tech CSE final year student, aspiring to be backend developer",
  },
  summary:
    "I am a Computer Science undergraduate. I have internship experience where I built REST APIs in Node.js. I have strong foundation in data structures and databases.",
  experience: [{
    ...sampleResume.experience[0],
    bullets: [
      "I worked on a UPI reconciliation dashboard and what I did was build 6 REST endpoints using Node.js/Express.",
      "There was a slow report query taking 4s and I added PostgreSQL indexes and got it down to 300ms.",
    ],
  }],
  projects: [{
    ...sampleResume.projects[0],
    description: "A portal for the placement cell where drives and student applications are tracked.",
    bullets: ["400+ students from two batches used it."],
  }],
  skills: [{
    id: "sk-1",
    category: "Skills",
    skills: ["Git", "SQL", "Node.js", "Java", "PostgreSQL", "TypeScript", "Python", "Next.js"],
  }],
} satisfies ResumeInput;

// An anonymised real resume, used at its owner's request: no real name,
// employers, products, clients, domain, college, links or dates (generic, as
// its owner chose). Skills and numbers are the original's.
const arjunPersonal = {
  fullName: "Arjun Rao",
  email: "arjun.rao@example.com",
  phone: "+919000000000",
  city: "Bengaluru",
  links: [],
};

// The original's order: recent work before education, as suits a job switcher.
const arjunMeta = { sectionOrder: ["summary", "skills", "experience", "projects", "education"] } satisfies ResumeInput["meta"];

const arjunEducation: ResumeInput["education"] = [
  { id: "edu-1", level: "postgraduate", institution: "Example University", degree: "MCA" },
  { id: "edu-2", level: "undergraduate", institution: "Example University", degree: "B.Sc.", fieldOfStudy: "Computer Science" },
];

const arjunAfter = {
  schemaVersion: 2,
  personal: { ...arjunPersonal, headline: "Front-End Developer | React.js · JavaScript · TypeScript" },
  summary:
    "Frontend Developer with 2+ years building scalable, multi-tenant web apps using React, Next.js, and TypeScript. Currently delivering document-processing products.",
  skills: [
    { id: "sk-1", category: "Languages", skills: ["JavaScript (ES6+)", "TypeScript", "HTML5", "CSS3"] },
    { id: "sk-2", category: "Frameworks & Libraries", skills: ["React.js", "Next.js", "React Hooks", "Context API", "Redux", "Zustand"] },
    { id: "sk-3", category: "UI & Visualisation", skills: ["Tailwind CSS", "Material UI", "Bootstrap", "Responsive Design"] },
    { id: "sk-4", category: "APIs & Backend", skills: ["Python", "REST APIs", "GraphQL", "Node.js", "MongoDB"] },
    { id: "sk-5", category: "Testing & Quality", skills: ["Unit Testing", "Jest", "React Testing Library", "ESLint"] },
    { id: "sk-6", category: "Tools & Practices", skills: ["Git", "GitHub", "Docker", "Webpack", "npm", "Agile/Scrum", "Code Reviews"] },
  ],
  experience: [
    {
      id: "exp-1", type: "full_time", role: "Software Engineer (Frontend)", organization: "SaaS company", location: "Bengaluru",
      bullets: [
        "Develop frontend modules for a document-processing product.",
        "Handled production fixes, code reviews and staging releases across two products.",
        "Mentored junior developers on React, TypeScript and component-design practices.",
      ],
    },
    {
      id: "exp-2", type: "full_time", role: "Frontend Developer", organization: "Software company", location: "Bengaluru",
      bullets: [
        "Built responsive web apps with React, Next.js, TypeScript, Material UI and Tailwind CSS using CSR, SSR, SSG and ISR.",
        "Developed reusable UI components, integrated REST APIs and delivered accessible, cross-browser interfaces.",
        "Optimized frontend performance and wrote unit tests with Jest and React Testing Library.",
      ],
    },
    {
      id: "exp-3", type: "internship", role: "Frontend Developer Intern", organization: "Startup", location: "Bengaluru",
      bullets: [
        "Developed SPA features with React, Next.js, GraphQL and MongoDB using reusable components.",
        "Worked with Git workflows, Webpack and npm for builds and team collaboration.",
      ],
    },
  ],
  projects: [
    {
      id: "proj-1", name: "Multi-Tenant Admin Platform",
      description: "Developed a multi-tenant admin panel featuring tenant management, billing, analytics, user access controls, and audit logs.",
      techStack: [],
      bullets: [
        "Built server-side search and pagination, and skeleton loading across 20+ pages.",
        "Added session-expiry warnings, idle-timeout handling and automatic logout to strengthen application security.",
        "Contributed to migrating the legacy React application to Next.js and TypeScript.",
      ],
    },
  ],
  education: arjunEducation,
  meta: arjunMeta,
} satisfies ResumeInput;

const arjunBefore = {
  schemaVersion: 2,
  personal: { ...arjunPersonal, headline: "Front-End Developer (React.js, JavaScript, TypeScript)" },
  summary:
    "I am a Frontend Developer, 2+ years. I work on scalable, multi-tenant web apps in React, Next.js, TypeScript. Currently doing document-processing products.",
  skills: [
    { id: "sk-1", category: "Skills",
      skills: ["HTML5", "CSS3", "JavaScript (ES6+)", "TypeScript", "React.js", "React Hooks", "Context API", "Redux", "Zustand",
        "Next.js", "Tailwind CSS", "Material UI", "Bootstrap", "Responsive Design", "Python", "REST APIs", "GraphQL",
        "Node.js", "MongoDB"] },
    { id: "sk-2", category: "Other",
      skills: ["Unit Testing", "Jest", "React Testing Library", "ESLint", "Git", "GitHub", "Docker", "Webpack", "npm",
        "Agile/Scrum", "Code Reviews"] },
  ],
  experience: [
    {
      ...arjunAfter.experience[0],
      bullets: [
        "Working on frontend modules for a document-processing product.",
        "Did production fixes, code reviews, staging releases for two products.",
        "Mentoring junior developers in React, TypeScript, component-design practices.",
      ],
    },
    {
      ...arjunAfter.experience[1],
      bullets: [
        "Responsive web apps using React, Next.js, TypeScript, Material UI, Tailwind CSS (CSR, SSR, SSG, ISR).",
        "Reusable UI components, REST APIs integration, accessible and cross-browser interfaces.",
        "Frontend performance optimized, unit tests written in Jest and React Testing Library.",
      ],
    },
    {
      ...arjunAfter.experience[2],
      bullets: [
        "SPA features in React, Next.js, GraphQL, MongoDB with reusable components.",
        "Git workflows, Webpack, npm for builds and team collaboration.",
      ],
    },
  ],
  projects: [
    {
      ...arjunAfter.projects[0],
      description: "Multi-tenant admin panel with tenant management, billing, analytics, user access controls, audit logs.",
      bullets: [
        "Server-side search, pagination and skeleton loading done for 20+ pages.",
        "Session-expiry warnings, idle-timeout handling, automatic logout for application security.",
        "Was part of migrating the legacy React application to Next.js and TypeScript.",
      ],
    },
  ],
  education: arjunEducation,
  meta: arjunMeta,
} satisfies ResumeInput;

export const LANDING_EXAMPLES: readonly LandingExample[] = Object.freeze([
  { id: "fresher", label: "Fresher", caption: "Every detail comes from Ananya’s original.", before: ananyaBefore, after: sampleResume },
  { id: "switching", label: "Switching jobs", caption: "Every detail comes from Arjun’s original.", before: arjunBefore, after: arjunAfter },
]);
