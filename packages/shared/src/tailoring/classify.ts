import { parseExperienceTerm } from "./experience";
import { isLocation } from "./job";
import { isDegreeTerm, isGenericTerm, isSoftSkill, normalizeTerm, TERM_ALIASES, termAlternatives } from "./terms";

export type JobTermKind = "skill" | "duty" | "title" | "years" | "domain" | "education" | "other";

const PRACTICES = new Set([
  "sdk design", "api design", "rest api design", "system architecture", "software architecture",
  "system design", "backend development", "frontend development", "data modeling", "data modelling",
]);

export function isPractice(term: string): boolean {
  return PRACTICES.has(normalizeTerm(term));
}

// Only whole skill names qualify. A tool mentioned inside a duty does not make the duty a skill.
const SKILLS = new Set([
  ...PRACTICES,
  ...TERM_ALIASES.flat(),
  ...`python java c kotlin swift ruby php rust scala r dart bash matlab perl go lua elixir groovy haskell solidity
  sql mysql sqlite mariadb redis cassandra dynamodb snowflake bigquery elasticsearch oracle supabase firebase
  docker jenkins git github gitlab bitbucket linux unix terraform ansible nginx prometheus grafana datadog
  kafka rabbitmq airflow helm azure vercel netlify lambda ec2 s3 jira postman swagger jupyter
  redux scss sass less bootstrap jquery webpack vite babel yarn pnpm flutter svelte storybook wcag amcharts d3.js
  jest mocha cypress playwright selenium junit pytest tdd bdd spring springboot django flask fastapi graphql
  grpc websocket websockets microservices oauth jwt soap .net asp.net rails nuxt.js nestjs laravel
  pandas numpy scipy matplotlib seaborn tensorflow pytorch keras opencv tableau statistics spark hadoop
  genai llm llms rag chatgpt claude copilot gemini langchain openai huggingface
  figma sketch photoshop illustrator canva catia ansys autocad solidworks upi incident.io`.split(/\s+/),
  "tcp/ip", "pl/sql", "a/b testing", "ui/ux", "ruby on rails", "asp.net core", "entity framework",
  "github copilot", "claude code", "github actions", "github enterprise", "gitlab ci", "azure devops", "azure pipelines",
  "visual studio code", "vs code", "version control", "remote config", "apache kafka", "apache spark", "apache airflow",
  "spring boot", "spring security", "web services",
  "object oriented design", "data analysis", "data visualization", "data analytics",
  "deep learning", "computer vision", "generative ai", "prompt engineering", "large language models", "neural networks",
  "integration testing", "automated testing", "manual testing", "end-to-end testing", "test driven development",
  "test-driven development", "quality assurance", "adobe xd", "adobe photoshop", "adobe illustrator", "digital marketing",
  "lean manufacturing", "six sigma", "content writing", "customer support tools", "design patterns", "distributed systems",
  "sql server", "microsoft sql server", "oracle database", "aws lambda", "amazon s3", "google analytics", "ms office",
].map(normalizeTerm));

/** Words that make a term a phrase ("work in a fast-paced environment"), never a product name. */
const PHRASE_WORDS = /\b(?:in|with|the|of|for|to|and|a|an|on|across|at|by|from|into|our|your|their|as|or)\b/i;
/** Teams and units, not tools: "DevSecOps COE", "Platform Team", "Cloud Practice". */
const ORG_UNIT = /\b(?:coe|coes|team|teams|department|division|office|center|centre|group|unit|practice|guild|chapter)$/i;
/** Endings product names carry: "Tally ERP", "Strapi CMS", "Power BI", "Next.js". */
const PRODUCT_SUFFIX = /(?:\.(?:js|ts|io|net|ai)|\s(?:erp|crm|cms|sdk|api|sql|db|bi|cad|studio|cloud|suite))$/i;

/**
 * A tool the lists don't know yet still looks like one: a single capitalised
 * name ("Storyblok", "Zustand"), an acronym ("SAP FICO", "GST filing"), mixed
 * case ("SolidWorks"), letters with digits ("Web3"), a ".js"-style name or a
 * product ending ("Tally ERP"). At most 3 words and no phrase words, so duties,
 * titles and sentences ("collaborate with cross-functional teams") never pass,
 * and never only a place ("Bengaluru").
 */
export function looksLikeToolName(term: string): boolean {
  const raw = term.trim();
  const words = raw.split(/\s+/).filter(Boolean);
  if (words.length === 0 || words.length > 3 || PHRASE_WORDS.test(raw) || ORG_UNIT.test(raw) || isLocation(raw)) return false;
  if (PRODUCT_SUFFIX.test(raw)) return true;
  if (words.length === 1 && /^[A-Z][a-z]{2,}$/.test(raw)) return true;
  return words.some(
    (w) =>
      (/^[A-Z][A-Z0-9&]{1,5}$/.test(w) && /[A-Z].*[A-Z]|[A-Z]\d/.test(w)) || // acronym: SAP, GST, ERP, S3
      /[a-z][A-Z]/.test(w) || // mixed case: SolidWorks, PowerShell
      /[A-Za-z]\d|\d[A-Za-z]/.test(w) || // letters with digits: Web3, ES6
      /\.(?:js|ts|io|net)$/i.test(w),
  );
}

function singleKind(term: string): JobTermKind {
  const text = normalizeTerm(term);
  if (isDegreeTerm(term)) return "education";
  if (/\b(?:years?|yrs?)\b|\bexperience$/.test(text) && text !== "user experience") return "years";
  if (/^lead .+ (?:developer|engineer|architect|designer|scientist|analyst)$/.test(text)) return "title";
  if (/^(?:mentor|coach|lead|build|develop|create|maintain|manage|design|deliver|implement|write|participate|collaborate|support|monitor|ensure|improve|troubleshoot|review|optimize|work|own)\s/.test(text)
      && !SKILLS.has(text)) return "duty";
  if (/\b(?:engineer|developer|architect|manager|designer|scientist|analyst|consultant|specialist|officer|intern|trainee|director|founder|lead|scrum master)(?:\s+(?:i{1,3}|iv|\d+))?$/.test(text)) return "title";
  if (/\b(?:vehicles?|industries|sectors?|fintech|banking|healthcare|automotive|insurance|retail|e-commerce|ecommerce|telecom|domains?|data platforms?)$/.test(text)) return "domain";
  if (/\b(?:discussions?|root[ -]cause analysis|documents?|reliability|migrations?|on-call|incidents?|support|tickets?|meetings?)$/.test(text)
      || /^(?:scalable|reliable|high[- ]performance|robust|secure|highly available)\s/.test(text)
      || /^(?:back|front)[- ]?end .*services?$/.test(text)) return "duty";
  if (isGenericTerm(term) || isSoftSkill(term)) return "other";
  const withoutVersion = text.replace(/\s+v?\d+(?:\.\d+)*\+?$/, "");
  if (SKILLS.has(text) || SKILLS.has(withoutVersion)) return "skill";
  // Not in the lists: a real tool must still be scored (with "I know this"); phrases stay unscored.
  return looksLikeToolName(term) ? "skill" : "other";
}

/**
 * AI buckets indicate priority only. A term the lists don't know is a skill
 * when it looks like a product name (looksLikeToolName), else unscored;
 * mixed alternatives stay unscored.
 */
export function classifyJobTerm(term: string): JobTermKind {
  if (parseExperienceTerm(term)) return "years";
  const whole = singleKind(term);
  if (whole !== "other") return whole;
  const parts = termAlternatives(term);
  if (parts.length < 2) return "other";
  const kinds = parts.map(singleKind);
  return kinds.every((k) => k === kinds[0]) ? kinds[0]! : "other";
}
