import { normalizeDashes } from "../edits/dashes";
import type { Resume } from "../schemas/resume";

/**
 * Matching JD terms against resume text (Step 2.5). Pure and deterministic:
 * the match score, the "You have / Missing" lists, the JD-skill filter and the
 * reorders all use these functions, so they agree with each other.
 */

/**
 * Spellings of the same skill. A term matches when ANY spelling in its group
 * appears ("RESTful services" in a JD is found by "REST APIs" in a resume).
 * Lowercase. Keep groups to true equivalents; never group different skills
 * ("Git" and "GitHub" stay apart). Single common words ("go") are left out.
 */
export const TERM_ALIASES: readonly (readonly string[])[] = Object.freeze([
  ["javascript", "js", "ecmascript", "es6"],
  ["typescript", "ts"],
  ["react", "react.js", "reactjs"],
  ["react native", "react-native"],
  ["node.js", "nodejs", "node"],
  ["express", "express.js", "expressjs"],
  ["next.js", "nextjs"],
  ["vue", "vue.js", "vuejs"],
  ["angular", "angularjs", "angular.js"],
  ["postgresql", "postgres"],
  ["mongodb", "mongo"],
  ["rest", "restful", "rest api", "rest apis", "restful api", "restful apis", "restful services", "restful web services", "rest services", "rest endpoints"],
  ["html", "html5"],
  ["css", "css3"],
  ["tailwind", "tailwind css", "tailwindcss"],
  ["material ui", "material-ui", "mui"],
  ["machine learning", "ml"],
  ["natural language processing", "nlp"],
  ["artificial intelligence", "ai"],
  ["power bi", "powerbi"],
  ["microsoft excel", "ms excel", "excel", "advanced excel"],
  ["c++", "cpp"],
  ["c#", "csharp"],
  ["golang", "go lang"],
  ["aws", "amazon web services"],
  ["gcp", "google cloud", "google cloud platform"],
  ["ci/cd", "cicd", "ci cd", "continuous integration"],
  ["kubernetes", "k8s"],
  ["scikit-learn", "sklearn", "scikit learn"],
  ["autocad", "auto cad"],
  ["solidworks", "solid works"],
  ["object-oriented programming", "object oriented programming", "oop", "oops"],
  ["data structures and algorithms", "data structures & algorithms", "dsa"],
  ["unit testing", "unit tests"],
  ["react testing library", "rtl", "testing library"],
  ["npm", "node package manager"],
  ["responsive design", "responsive web design", "responsive ui", "responsive"],
  ["accessibility", "accessible", "web accessibility", "a11y"],
  ["user interface", "ui"],
  ["user experience", "ux"],
  ["computer-aided design", "computer aided design", "cad"],
  ["gd&t", "geometric dimensioning and tolerancing"],
  ["b.tech", "btech", "b. tech", "bachelor of technology"],
  ["b.e.", "b.e", "bachelor of engineering"],
  ["m.tech", "mtech", "m. tech", "master of technology"],
  ["bca", "bachelor of computer applications"],
  ["mca", "master of computer applications"],
  ["b.sc", "bsc", "b.sc.", "bachelor of science"],
  ["m.sc", "msc", "m.sc.", "master of science"],
]);

/**
 * Process words and ways of working that aren't a concrete skill, tool or
 * technology ("code reviews", "pair programming", "growth mindset"): shown as
 * "Also mentioned (not scored)", never scored (a JD's "security", "best
 * practices" or "Agile Delivery Team" says nothing a resume can show as a
 * skill). A term is generic when EVERY word of it is here, so "CI/CD
 * migrations" and "Azure DevOps" stay scored. Lowercase.
 */
export const GENERIC_WORDS: ReadonlySet<string> = new Set([
  "agile", "scrum", "kanban", "security", "secure", "governance", "compliance", "standards", "standard", "best", "practices",
  "practice", "debugging", "debug", "troubleshooting", "performance", "tuning", "optimization", "optimisation", "profiling",
  "delivery", "team", "teams", "full", "stack", "full-stack", "fullstack", "end-to-end", "development", "software",
  "engineering", "quality", "code", "coding", "review", "reviews", "documentation", "maintenance", "scalability",
  "reliability", "innovation", "migration", "migrations", "deployment", "deployments", "process", "processes",
  "methodology", "methodologies", "sdlc", "requirements", "stakeholder", "stakeholders", "management", "support",
  "monitoring", "production", "environment", "environments", "solutions", "solution", "enterprise", "coe", "excellence",
  "center", "centre", "of", "and", "&", "the", "in", "for", "with", "to", "a", "an", "modern", "strong", "good", "high",
  "industry", "cross-functional", "practices,", "principles", "guidelines", "policies",
  // Ways of working: "pair programming", "growth mindset", "continuous improvement", "feedback culture".
  "pair", "programming", "mindset", "growth", "continuous", "improvement", "improvements", "feedback", "orientation",
  "oriented", "culture", "mentoring", "mentorship", "learning", "knowledge", "sharing", "collaboration", "collaborative",
  "ceremonies", "sprint", "sprints", "retrospectives", "stand-ups", "standups", "ways", "working", "work", "mindful",
  // Business words: "content planning", "asset management", "AI-driven workflows", "scalable services".
  "content", "planning", "asset", "assets", "workflow", "workflows", "ai-driven", "data-driven", "driven", "scalable",
  "service", "services", "strategy", "strategies", "operations", "business", "robust", "efficient", "high-quality",
  // People, places and products: "US stakeholders", "distributed delivery teams", "Customer self-service portals".
  "us", "uk", "eu", "global", "international", "distributed", "offshore", "onshore", "onsite", "remote", "customer",
  "customers", "client", "clients", "self-service", "self", "portal", "portals", "partners", "vendors",
]);

/**
 * Job duties, not skills: "L3 support", "24x7 on-call", "P1/P2 incidents",
 * "backend REST services" (the skill is "REST APIs"). Whole phrases only:
 * "REST" or "REST APIs" alone stay scored.
 */
const DUTY_WORDS: ReadonlySet<string> = new Set([
  "l1", "l2", "l3", "l4", "tier", "tier-1", "tier-2", "tier-3", "24x7", "24×7", "24", "7", "on-call", "oncall", "on", "call",
  "p0", "p1", "p2", "p3", "p4", "incident", "incidents", "escalation", "escalations", "ticket", "tickets", "sla", "slas",
  "shift", "shifts", "rotation", "rotations", "rota", "triage", "outage", "outages", "issue", "issues", "resolution",
]);
/** "backend REST services", "back-end web services": a duty phrase, unlike "REST APIs" or "Web Services (AWS)". */
const SERVICE_DUTY = /^(?:back|front)[- ]?end(?: (?:rest|restful|web|api|micro))* services?$/;

/** Is this JD term a generic process word or a job duty, not a skill a resume can show? */
export function isGenericTerm(term: string): boolean {
  const t = normalizeTerm(term);
  if (SERVICE_DUTY.test(t)) return true;
  const words = t.split(/[\s/]+/).filter(Boolean);
  if (words.length === 0) return false;
  if (words.every((w) => GENERIC_WORDS.has(w))) return true;
  // A duty phrase: duty and generic words only, with at least one duty word ("24x7 on-call", "P1/P2 incidents").
  return words.some((w) => DUTY_WORDS.has(w)) && words.every((w) => DUTY_WORDS.has(w) || GENERIC_WORDS.has(w));
}

/** Degrees a JD may list as alternatives ("B.Tech / BCA / M.Tech"): they count as ONE education requirement. */
const DEGREE_TERMS: ReadonlySet<string> = new Set([
  "b.tech", "btech", "b. tech", "b.e.", "b.e", "be", "bca", "b.sc", "bsc", "b.sc.", "bs", "b.s.", "ba", "b.a.", "b.com", "bcom",
  "bba", "m.tech", "mtech", "m. tech", "m.e.", "m.e", "mca", "m.sc", "msc", "m.sc.", "ms", "m.s.", "mba", "m.com", "ph.d", "phd",
  "bachelor of technology", "bachelor of engineering", "bachelor of computer applications", "bachelor of science",
  "master of technology", "master of computer applications", "master of science",
]);
/** "Bachelor's degree", "any graduate", "engineering degree": met by any UG or PG degree. */
const ANY_DEGREE = /\b(bachelor'?s?( degree)?|master'?s? degree|masters? of|(any |under|post-?)graduate|graduation|degree)\b/;

/** Is this JD term a degree (a specific one, or "a bachelor's degree")? */
export function isDegreeTerm(term: string): boolean {
  const t = normalizeTerm(term);
  return DEGREE_TERMS.has(t) || ANY_DEGREE.test(t) || degreeToken(t) !== null;
}

/** The degree a term starts with ("B.E. in Computer Science" -> "b.e."), or null. */
export function degreeToken(term: string): string | null {
  const t = normalizeTerm(term);
  if (DEGREE_TERMS.has(t)) return t;
  for (const d of [...DEGREE_TERMS].sort((a, b) => b.length - a.length)) {
    if (d.length > 2 && (t.startsWith(`${d} `) || t.startsWith(`${d.replace(/\.$/, "")} `))) return d;
  }
  return null;
}

/** "Bachelor's degree", "any graduate": a degree requirement any UG or PG degree meets. */
export function isAnyDegreeTerm(term: string): boolean {
  return ANY_DEGREE.test(normalizeTerm(term)) && !DEGREE_TERMS.has(normalizeTerm(term));
}

/**
 * Soft skills: shown in their own group ("Soft skills (not scored)") and
 * NEVER scored, because anyone can type them and a JD's "team player" says
 * nothing a recruiter can check. Each group is one soft skill; lowercase.
 */
export const SOFT_SKILLS: readonly (readonly string[])[] = Object.freeze([
  ["communication", "communication skills", "verbal communication", "written communication", "good communicator", "communicator"],
  ["teamwork", "team player", "team work", "collaborative", "collaboration", "works well in a team", "team spirit"],
  ["hard-working", "hardworking", "hard working", "diligent", "dedicated"],
  ["problem solving", "problem-solving", "problem solver", "problem-solving skills", "problem solving skills"],
  ["leadership", "leadership skills", "leader"],
  ["time management", "time-management", "punctual"],
  ["adaptability", "adaptable", "flexible", "flexibility"],
  ["attention to detail", "detail-oriented", "detail oriented"],
  ["self-motivated", "self motivated", "self-starter", "self starter", "proactive", "motivated"],
  ["quick learner", "fast learner", "eager to learn", "willingness to learn", "willing to learn", "learning attitude"],
  ["interpersonal skills", "interpersonal"],
  ["critical thinking", "analytical thinking", "analytical skills", "analytical"],
  ["creativity", "creative"],
  ["work ethic", "strong work ethic"],
  ["positive attitude", "positive"],
  ["multitasking", "multi-tasking"],
  ["presentation skills", "presentation"],
  ["ownership", "accountability", "accountable"],
]);

/** Lowercase, dash look-alikes as "-", single spaces, no trailing punctuation. */
export function normalizeTerm(term: string): string {
  return normalizeDashes(term)
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.,;:!?]+$/, "")
    // "React JS", "Node JS": the JD's spaced spelling of "React.js", "Node.js".
    .replace(/^([a-z0-9]+) js$/, "$1.js");
}

const groupIndex = (groups: readonly (readonly string[])[]) => {
  const index = new Map<string, readonly string[]>();
  for (const group of groups) for (const t of group) index.set(t, group);
  return index;
};
const ALIASES = groupIndex(TERM_ALIASES);
const SOFT = groupIndex(SOFT_SKILLS);

/** The term without a plural "s" ("REST APIs" -> "rest api"), when it has one. */
const singular = (t: string) => (/[a-z]{3,}s$/.test(t) && !/ss$/.test(t) ? t.slice(0, -1) : t);

/** Every spelling that counts as this term: its alias (or soft-skill) group, plus singular/plural forms. */
export function termVariants(term: string): string[] {
  const t = normalizeTerm(term);
  const group = ALIASES.get(t) ?? ALIASES.get(singular(t)) ?? SOFT.get(t) ?? SOFT.get(singular(t)) ?? [t];
  const out = new Set<string>();
  for (const v of group) {
    out.add(v);
    out.add(singular(v));
    if (v.endsWith(".js")) out.add(`${v.slice(0, -3)} js`); // a resume that writes "React JS"
  }
  out.add(t);
  out.add(singular(t));
  return [...out].filter(Boolean);
}

/** One key per term: two spellings of the same skill have the same key. */
export function termKey(term: string): string {
  const t = normalizeTerm(term);
  const group = ALIASES.get(t) ?? ALIASES.get(singular(t)) ?? SOFT.get(t) ?? SOFT.get(singular(t));
  return group ? group[0]! : singular(t);
}

/** Is this a soft skill ("Team player", "excellent communication skills")? */
export function isSoftSkill(term: string): boolean {
  const t = normalizeTerm(term);
  if (SOFT.has(t) || SOFT.has(singular(t))) return true;
  // "Excellent communication skills", "strong problem-solving ability": a soft skill with a qualifier.
  const words = ` ${t} `;
  return SOFT_SKILLS.some((group) => group.some((s) => s.length > 5 && words.includes(` ${s} `)));
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Terms that read as one, so ONE requirement ("CI/CD", "TCP/IP"): never split
 * into alternatives. Every TERM_ALIASES spelling counts too. Lowercase.
 */
const NO_SPLIT: ReadonlySet<string> = new Set(["ci/cd", "tcp/ip", "pl/sql", "a/b testing", "ui/ux", "i/o", "input/output", "client/server", "24/7", "r&d", "b2b", "b2c"]);

/** "libraries", "tools": the category word in "data visualization libraries (AmCharts, D3.js)". */
const CATEGORY_WORDS = /\s+(libraries|library|tools|tool|frameworks|framework|platforms|platform|technologies|technology|languages|language)$/;

/**
 * A JD term's alternatives: every spelling that meets it on its own.
 * "CSS3/SCSS", "NPM/Yarn", "Jenkins / GitHub Actions / Azure DevOps",
 * "Java or Kotlin" and "data visualization libraries (AmCharts, D3.js)" are
 * ONE requirement each, met when the resume has ANY of the parts (for the
 * last: "data visualization", "AmCharts" or "D3.js"). Split on "/", ",",
 * " or " and parentheses; never inside a term that reads as one ("CI/CD",
 * any TERM_ALIASES spelling). " and " is not split: "HTML and CSS" asks for
 * both. Returns [term] when there's nothing to split.
 */
export function termAlternatives(term: string): string[] {
  const whole = term.trim();
  const keep = (t: string) => NO_SPLIT.has(normalizeTerm(t)) || ALIASES.has(normalizeTerm(t));
  if (!whole || keep(whole)) return [whole];
  const parts: string[] = [];
  // "X (A, B)": the head without its category word, then the examples.
  const paren = /^(.*?)\(([^()]*)\)(.*)$/.exec(whole);
  const pieces = paren ? [paren[1]!.trim().replace(CATEGORY_WORDS, ""), paren[2]!, paren[3]!] : [whole];
  for (const piece of pieces) {
    for (const p of piece.split(/\s*,\s*|\s+or\s+/i)) {
      const t = p.trim();
      if (!t) continue;
      if (keep(t) || !t.includes("/")) parts.push(t);
      else parts.push(...t.split(/\s*\/\s*/).map((x) => x.trim()).filter(Boolean));
    }
  }
  const unique = [...new Map(parts.filter((p) => /[a-z0-9]/i.test(p)).map((p) => [normalizeTerm(p), p])).values()];
  return unique.length > 0 ? unique : [whole];
}

/**
 * Names that hold a shorter term but are a different thing: "React" is not
 * found inside "React Testing Library", nor "Azure" inside "Azure DevOps".
 * Matching takes the longest name first and consumes it (textHasTerm).
 * Lowercase; a name that implies the shorter one ("Spring Boot" -> Spring,
 * "CI/CD migrations" -> CI/CD) doesn't belong here.
 */
export const COMPOUND_NAMES: readonly string[] = Object.freeze([
  "react testing library", "react native", "azure devops", "spring security", "angular material", "material ui", "vue test utils",
  "visual studio code", "node-red",
]);

/** `text` with every compound name that holds the searched term (and isn't a spelling of it) blanked out. */
function consumeCompounds(text: string, variants: readonly string[]): string {
  let out = text;
  for (const name of COMPOUND_NAMES) {
    if (variants.some((v) => v.includes(name) || name === v)) continue;
    if (!variants.some((v) => name.includes(v))) continue;
    out = out.replace(new RegExp(`(^|[^a-z0-9])${escapeRe(name)}(?=$|[^a-z0-9])`, "gi"), (m, lead: string) => lead + " ".repeat(m.length - lead.length));
  }
  return out;
}

/* ----------------------------------------------------------- word forms */

const STOP_WORDS: ReadonlySet<string> = new Set(["and", "of", "the", "in", "for", "with", "to", "a", "an", "on", "&"]);
/** What a concept is about, not the concept: "accessible UI" is met by "accessible" alone. Skipped when other words remain. */
const CARRIER_WORDS: ReadonlySet<string> = new Set(["ui", "uis", "interface", "interfaces", "component", "components", "web", "app", "apps", "application", "applications", "pages", "page"]);
/** Alias spellings that are concepts, not names: a term made of one of them still matches its word forms. */
const CONCEPT_ALIASES: ReadonlySet<string> = new Set(["accessibility", "accessible", "responsive"]);
/** A concept term's words that must be found: carrier words dropped when another word remains. */
function conceptWords(term: string): string[] {
  const words = normalizeTerm(term).split(/[\s-]+/).filter((w) => w && !STOP_WORDS.has(w));
  const core = words.filter((w) => !CARRIER_WORDS.has(w));
  return core.length > 0 ? core : words;
}
const SUFFIXES = [
  "izations", "isations", "ibilities", "abilities", "ization", "isation", "ibility", "ability", "iveness", "ations", "ation", "nesses",
  "ments", "ment", "ness", "izing", "ising", "ized", "ised", "izes", "ises", "ize", "ise", "ible", "able", "ings", "ing", "ions", "ion",
  "ers", "er", "ed", "es", "s",
] as const;
/** Bare words that name something else: "Access" (the database) isn't accessibility, "Express" isn't expressing. */
const NOT_A_FORM: ReadonlySet<string> = new Set(["access", "express", "spring", "swift", "rust", "test"]);

/**
 * A light stem for concept words: "accessible" / "accessibility" -> "access",
 * "optimized" / "optimization" -> "optim", "tested" / "testing" -> "test".
 * Strips one common suffix, keeping at least 4 letters.
 */
export function wordStem(word: string): string {
  const w = word.toLowerCase();
  for (const suffix of SUFFIXES) {
    if (w.endsWith(suffix) && w.length - suffix.length >= 4) return w.slice(0, -suffix.length);
  }
  return w;
}

/**
 * Is this JD term a concept ("accessibility", "performance optimization",
 * "unit testing") rather than a tech name? Concept terms also match other
 * forms of their words (a word with TERM_ALIASES spellings through those);
 * tech names ("GitHub", "SCSS", "Node.js", a single TERM_ALIASES name, any
 * COMPOUND_NAMES name) and short words ("C", "Go") only match as written. A
 * capitalized single name ("Jest") stems to itself or a harmless form.
 */
export function isConceptTerm(term: string): boolean {
  const raw = term.trim();
  const t = normalizeTerm(raw);
  if (!/^[a-z][a-z -]*$/.test(t) || COMPOUND_NAMES.includes(t)) return false;
  // "GitHub", "SCSS", "jQuery": internal or all capitals mark a name.
  if (raw.split(/\s+/).some((w) => !CARRIER_WORDS.has(w.toLowerCase()) && (/[a-z][A-Z]/.test(w) || (w.length > 1 && w === w.toUpperCase())))) return false;
  const words = conceptWords(t);
  // Every word a real word (4+ letters) that isn't itself a tech spelling ("react", "node", "excel").
  return words.length > 0 && words.every((w) => w.length >= 4 || ALIASES.has(w)) && !(words.length === 1 && ALIASES.has(words[0]!) && !CONCEPT_ALIASES.has(words[0]!));
}

/**
 * A concept term found through other forms of its words, all in one line
 * ("performance optimization" in "Optimized page load performance";
 * "accessibility" in "Made the portal accessible"). A bare word that names
 * something else ("Access") only counts when the term itself uses it.
 */
function hasWordForms(text: string, term: string): boolean {
  const words = conceptWords(term);
  const stems = words.map(wordStem);
  return text.split(/\n|[.;!?](?:\s|$)/).some((line) => {
    const forms = new Map<string, Set<string>>();
    for (const w of line.toLowerCase().match(/[a-z]+/g) ?? []) {
      const stem = wordStem(w);
      if (!forms.has(stem)) forms.set(stem, new Set());
      forms.get(stem)!.add(w);
    }
    return stems.every((stem, i) => {
      // A word with its own spellings ("accessible" -> accessibility, a11y) is found through them.
      if (ALIASES.has(words[i]!) && hasExact(line, words[i]!)) return true;
      const seen = forms.get(stem);
      if (!seen) return false;
      return [...seen].some((w) => !NOT_A_FORM.has(w) || w === words[i]);
    });
  });
}

/**
 * Whole-term match (a compound name such as "React Testing Library" is
 * consumed first, so "React" isn't found inside it); a concept term also
 * matches other forms of its words in one line (isConceptTerm). Long spellings: case-insensitive, not inside a longer
 * word. Spellings of 1-2 characters ("C", "R", "AI", "JS") are matched in
 * the ORIGINAL case only and never next to +, #, & or . ("C" isn't found in
 * "C++" or "R&D"), so they don't match random letters.
 */
export function textHasTerm(text: string, term: string): boolean {
  // Concept words in another form: "accessible" for "accessibility", "tested" for "testing".
  return hasExact(text, term) || (isConceptTerm(term) && hasWordForms(consumeCompounds(normalizeDashes(text), termVariants(term)), term));
}

/** Any spelling of the term as written (no word forms). */
function hasExact(text: string, term: string): boolean {
  const variants = termVariants(term);
  // Longest name first: "React" isn't found inside "React Testing Library".
  const plain = consumeCompounds(normalizeDashes(text), variants);
  const lower = plain.toLowerCase();
  const exact = variants.some((v) => {
    if (v.replace(/[^a-z0-9]/g, "").length <= 2) {
      // The upper-case form ("AI", "C#") and the JD's own spelling when it is this variant.
      const exact = new Set([v.toUpperCase(), term.trim()].filter((s) => normalizeTerm(s) === v));
      return [...exact].some((s) => new RegExp(`(^|[^A-Za-z0-9+#&.])${escapeRe(s)}($|[^A-Za-z0-9+#&])`).test(plain));
    }
    return new RegExp(`(^|[^a-z0-9])${escapeRe(v)}($|[^a-z0-9])`).test(lower);
  });
  return exact;
}

/** Where a term can be found in a resume. `prominent` = where a recruiter or ATS looks first. */
export type ResumePlace = {
  section: "personal" | "summary" | "skills" | "experience" | "projects" | "education" | "certifications" | "achievements" | "positionsOfResponsibility" | "extracurriculars" | "languages";
  itemId?: string;
  /** Shown to the student: "Skills", "Project: Library API", "Internship at Example Fintech". */
  label: string;
  prominent: boolean;
  text: string;
};

const join = (...parts: Array<string | undefined | readonly string[]>) =>
  parts.flatMap((p) => (Array.isArray(p) ? p : p ? [p] : [])).join(" \n ");

/** Every place in the resume that can hold a term, with its text (no contact details or links). */
export function resumePlaces(resume: Resume): ResumePlace[] {
  const places: ResumePlace[] = [];
  if (resume.personal.headline) places.push({ section: "personal", label: "Headline", prominent: true, text: resume.personal.headline });
  if (resume.summary) places.push({ section: "summary", label: "Summary", prominent: true, text: resume.summary });
  for (const g of resume.skills) places.push({ section: "skills", itemId: g.id, label: "Skills", prominent: true, text: join(g.category, g.skills) });
  for (const e of resume.experience) {
    places.push({ section: "experience", itemId: e.id, label: `${e.role} at ${e.organization}`, prominent: false, text: join(e.role, e.bullets) });
  }
  for (const p of resume.projects) {
    places.push({ section: "projects", itemId: p.id, label: `Project: ${p.name}`, prominent: false, text: join(p.name, p.organization, p.role, p.description, p.bullets, p.techStack) });
  }
  for (const ed of resume.education) {
    places.push({ section: "education", itemId: ed.id, label: "Education", prominent: false, text: join(ed.degree, ed.fieldOfStudy, ed.highlights) });
  }
  for (const c of resume.certifications) {
    places.push({ section: "certifications", itemId: c.id, label: `Certification: ${c.name}`, prominent: false, text: join(c.name, c.issuer) });
  }
  const highlights = [
    ["achievements", "Achievements"],
    ["positionsOfResponsibility", "Positions of responsibility"],
    ["extracurriculars", "Extracurriculars"],
  ] as const;
  for (const [section, label] of highlights) {
    for (const h of resume[section]) places.push({ section, itemId: h.id, label, prominent: false, text: join(h.title, h.description) });
  }
  if (resume.languages.length > 0) {
    places.push({ section: "languages", label: "Languages", prominent: false, text: join(resume.languages.map((l) => l.name)) });
  }
  return places;
}

/** The places that mention `term` (any spelling), in resume order. */
export function findTerm(places: readonly ResumePlace[], term: string): ResumePlace[] {
  return places.filter((p) => textHasTerm(p.text, term));
}

/** Does the resume mention `term` anywhere (any spelling)? */
export function resumeHasTerm(resume: Resume, term: string): boolean {
  return findTerm(resumePlaces(resume), term).length > 0;
}
