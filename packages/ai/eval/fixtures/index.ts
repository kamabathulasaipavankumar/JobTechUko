import { ResumeSchema, type Resume } from "@jobtechuko/shared";
import { mechanical } from "./mechanical";
import { samplePlus } from "./sample-plus";
import { sparse } from "./sparse";
import { strong } from "./strong";

/**
 * Eval fixtures: fictional people (example.com emails, "Example" employers and
 * colleges), parsed with the shared ResumeSchema. Never add a real person's
 * resume here. Add a fixture: a new file + an entry below; the fixtures test
 * checks it parses.
 */
export type EvalFixture = { name: string; about: string; resume: Resume };

export const EVAL_FIXTURES: readonly EvalFixture[] = Object.freeze([
  { name: "sample-plus", about: "CS, CGPA, a fintech and a plain internship (the earlier evals' input)", resume: ResumeSchema.parse(samplePlus) },
  { name: "mechanical", about: "Mechanical, percentages, Maharashtra State Board X/XII, no internship", resume: ResumeSchema.parse(mechanical) },
  { name: "sparse", about: "very sparse: no headline or summary, one vague project bullet", resume: ResumeSchema.parse(sparse) },
  { name: "strong", about: "strong: two internships and a project with real metrics, CBSE X/XII", resume: ResumeSchema.parse(strong) },
]);
