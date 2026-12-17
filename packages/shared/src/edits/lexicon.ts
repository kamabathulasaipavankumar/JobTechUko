/**
 * Terms that name a skill, tool, degree or employer even when written in
 * lowercase. The never-invent validator rejects any of these in AI text unless
 * the resume already mentions them. Lowercase; multi-word terms allowed.
 * Extend it when evals show an invented term slipping through. Words that are
 * also common English ("react", "express", "rest", "excel", "go") are left out:
 * capitalized mid-sentence they are still caught as proper nouns.
 */
export const FACT_TERMS: readonly string[] = Object.freeze([
  // Languages
  "python", "java", "javascript", "typescript", "c++", "c#", "golang", "rust", "kotlin", "php",
  "ruby", "scala", "matlab", "perl", "sql", "nosql", "html", "html5", "css", "css3", "sass", "scss", "bash", "powershell", "solidity",
  // Frameworks / libraries
  "react native", "next.js", "nextjs", "angular", "vue", "svelte", "node.js", "nodejs",
  "django", "fastapi", "spring boot", "apache spark", "ruby on rails", "oracle db", "microsoft excel", "ms excel", "react.js", "reactjs", "express.js", "hibernate", ".net", "asp.net", "laravel", "flutter",
  "tailwind", "tailwind css", "bootstrap", "material ui", "material-ui", "mui", "chakra ui", "shadcn", "vite", "webpack", "jquery", "redux", "graphql", "tensorflow", "pytorch", "keras", "scikit-learn", "sklearn",
  "pandas", "numpy", "opencv", "langchain", "hugging face", "selenium", "playwright", "cypress", "jest", "junit",
  // Data / infra / cloud
  "mysql", "postgresql", "postgres", "mongodb", "redis", "sqlite", "firebase", "supabase", "elasticsearch",
  "kafka", "rabbitmq", "hadoop", "airflow", "snowflake", "bigquery", "power bi", "tableau",
  "aws", "azure", "gcp", "google cloud", "docker", "kubernetes", "k8s", "terraform", "ansible", "jenkins",
  "github actions", "ci/cd", "linux", "nginx", "vercel", "heroku", "git", "jira", "figma", "postman", "sap", "salesforce",
  // Fields / methods often invented as skills
  "machine learning", "deep learning", "nlp", "computer vision", "data science", "blockchain", "devops",
  "microservices", "restful", "agile", "scrum", "seo", "embedded c", "autocad", "solidworks", "ansys", "catia",
  "plc", "iot", "arduino", "raspberry pi", "verilog", "vhdl", "tally", "gst",
  // Degrees and certifications
  "b.tech", "btech", "b.e", "m.tech", "mtech", "m.e", "b.sc", "bsc", "m.sc", "msc", "bca", "mca", "bba", "mba",
  "b.com", "bcom", "m.com", "mcom", "phd", "ph.d", "cfa", "pmp", "ccna", "aws certified",
  // Employers commonly invented in fresher resumes
  "google", "microsoft", "amazon", "netflix", "ibm", "intel", "nvidia", "adobe",
  "infosys", "tcs", "tata consultancy services", "wipro", "hcl", "tech mahindra", "accenture", "cognizant",
  "capgemini", "deloitte", "kpmg", "pwc", "flipkart", "zomato", "swiggy", "paytm", "razorpay", "byju's",
  "reliance", "isro", "drdo", "l&t", "larsen & toubro",
]);

/**
 * Engineering concepts and qualities a student states about their own work.
 * Not "facts" for the never-invent check (an AI may not add them either, but
 * they are common words, so they'd cause false rejections there); used by the
 * never-drop check: a rewrite must not silently remove them, because that
 * turns a specific claim into a vague one. Lowercase; multi-word allowed.
 */
export const CONCEPT_TERMS: readonly string[] = Object.freeze([
  "component architecture", "component-based architecture", "reusable", "scalable", "modular", "maintainable",
  "responsive", "accessible", "accessibility", "cross-browser", "server-side rendering", "ssr", "state management",
  "rest api", "rest apis", "api integration", "authentication", "authorization", "role-based access",
  "unit tests", "unit testing", "integration tests", "end-to-end tests", "code review", "code reviews",
  "design system", "lazy loading", "caching", "pagination", "real-time", "websockets", "performance optimization",
  "data structures", "algorithms", "object-oriented", "oop", "mvc", "design patterns", "version control",
]);

/**
 * Unverifiable praise: claims of skill level, scale or quality a reviewer
 * can't check, which a model adds to sound impressive ("proven ability",
 * "expert", "high-traffic"). A proposal whose new text adds one the resume
 * doesn't already use is dropped (`unverifiedClaim`): describe only what the
 * resume states ("about 300 orders a day", not "high-traffic"). Lowercase;
 * hyphens and spaces are treated alike ("large-scale" = "large scale").
 * Extend it when evals show puffery slipping through.
 */
export const PRAISE_TERMS: readonly string[] = Object.freeze([
  // Skill level and experience
  "proven", "track record", "expert", "experts", "expertise", "extensive experience", "extensive knowledge",
  "deep knowledge", "in-depth knowledge", "deep understanding", "highly skilled", "seasoned", "mastery", "adept",
  "well-versed", "skilled professional",
  // Scale nobody stated
  "high-traffic", "high-throughput", "high-performance", "high-volume", "large-scale", "massive", "enterprise-grade",
  "enterprise-level", "production-grade", "mission-critical", "millions of users", "thousands of users",
  // Quality superlatives
  "industry-leading", "industry-standard", "world-class", "best-in-class", "cutting-edge", "state-of-the-art",
  "exceptional", "outstanding", "unparalleled", "top-notch",
  // Unmeasured magnitude
  "significantly", "dramatically", "drastically", "substantially", "vastly",
]);

/**
 * Stock phrases an application email shouldn't use (`application-email/filter.ts`):
 * empty openers, Indian-office set phrases and self-praise nobody can check.
 * A sentence is dropped when it adds one the resume doesn't already use
 * ("dynamic programming" in a project keeps "dynamic" allowed). Lowercase;
 * hyphens and spaces are treated alike.
 */
export const CLICHE_TERMS: readonly string[] = Object.freeze([
  // Openers
  "i am writing to express", "express my interest", "expressing my interest", "to whom it may concern",
  // Flattery of the employer
  "esteemed organisation", "esteemed organization", "esteemed company", "reputed organisation", "reputed organization",
  "reputed company", "prestigious organisation", "prestigious organization", "golden opportunity", "dream job", "dream company",
  // Office set phrases
  "do the needful", "kindly revert", "revert back", "humbly request", "humbly submit",
  // Self-praise
  "passionate", "go-getter", "team player", "hard-working", "self-motivated", "result-oriented", "results-driven",
  "dynamic", "perfect fit", "ideal candidate", "best candidate", "quick learner", "think outside the box", "synergy",
]);
