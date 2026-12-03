/**
 * Strong action verbs a bullet should start with (past tense, plus a few
 * present-tense forms for ongoing roles). Weak openers ("worked", "helped",
 * "responsible", "assisted") are deliberately absent. Lowercase.
 */
export const ACTION_VERBS: ReadonlySet<string> = new Set([
  "achieved", "analysed", "analyzed", "architected", "automated", "boosted", "built", "championed", "coded",
  "collaborated", "conducted", "configured", "coordinated", "created", "cut", "debugged", "decreased", "delivered",
  "deployed", "designed", "developed", "devised", "documented", "drove", "enabled", "engineered", "enhanced",
  "established", "evaluated", "executed", "expanded", "facilitated", "fixed", "founded", "generated", "grew",
  "guided", "identified", "implemented", "improved", "increased", "initiated", "integrated", "introduced",
  "launched", "led", "managed", "mentored", "migrated", "modelled", "modeled", "optimised", "optimized",
  "orchestrated", "organised", "organized", "overhauled", "piloted", "planned", "presented", "produced",
  "programmed", "prototyped", "published", "raised", "redesigned", "reduced", "refactored", "researched",
  "resolved", "restructured", "revamped", "saved", "scaled", "secured", "simplified", "shipped", "solved",
  "spearheaded", "streamlined", "strengthened", "taught", "tested", "trained", "transformed", "tripled",
  "doubled", "upgraded", "validated", "visualised", "visualized", "won", "wrote",
  // ongoing roles
  "build", "lead", "develop", "design", "manage", "maintain", "maintained", "own", "owned", "run", "ran",
]);

/** Buzzwords that weaken a summary. */
export const CLICHES: readonly string[] = Object.freeze([
  "hardworking", "hard-working", "passionate", "go-getter", "team player", "quick learner", "self-motivated",
  "dynamic", "detail-oriented", "result-oriented", "good opportunity", "seeking an opportunity",
]);
