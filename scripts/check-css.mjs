#!/usr/bin/env node
// Usage: pnpm check:css   (run after `pnpm build`)
//
// Checks that the production CSS really contains the design-token colours the app
// uses. A token missing from Tailwind's @theme, a class name built dynamically (so
// Tailwind never sees it) or a variable that isn't defined all render as the
// inherited colour without any error (the old live-text logo's "Uko" turned black).
//
// 1. Every `--color-<name>` in app/globals.css's @theme: its variable `--<name>`
//    must be defined in the built CSS.
// 2. Every base colour utility written literally in our source (`text-foreground`,
//    `bg-primary`, `border-input`, ...) must exist as a rule in the built CSS,
//    with the colour from its token.
// 3. Utilities in REQUIRED must exist even if no source file mentions them literally
//    (add one here when a colour must never silently disappear).
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const GLOBALS = path.join(root, "apps/web/app/globals.css");
const SOURCE_DIRS = ["apps/web/app", "apps/web/components", "apps/web/lib"];
const CSS_DIR = path.join(root, "apps/web/.next/static");
const UTILITIES = ["text", "bg", "border", "ring", "fill", "stroke", "outline", "decoration", "caret", "accent"];
const REQUIRED = ["text-foreground", "bg-primary"]; // body text and the primary CTA

function walk(dir, filter, out = []) {
  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return out;
  }
  for (const name of entries) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) walk(full, filter, out);
    else if (filter(full)) out.push(full);
  }
  return out;
}
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Tokens: `--color-<name>: var(--<name>)` inside @theme.
const globals = readFileSync(GLOBALS, "utf8");
const theme = globals.match(/@theme inline\s*\{([\s\S]*?)\n\}/)?.[1];
if (!theme) {
  console.error(`check:css: no "@theme inline { … }" block in ${path.relative(root, GLOBALS)}`);
  process.exit(1);
}
const tokens = new Map(); // name -> referenced variable
for (const m of theme.matchAll(/--color-([\w-]+):\s*var\(--([\w-]+)\)/g)) tokens.set(m[1], m[2]);

// Built CSS.
const cssFiles = walk(CSS_DIR, (f) => f.endsWith(".css"));
if (cssFiles.length === 0) {
  console.error("check:css: no CSS in apps/web/.next/static. Run `pnpm build` first.");
  process.exit(1);
}
const css = cssFiles.map((f) => readFileSync(f, "utf8")).join("\n");

const problems = [];

// 1. Each token's variable is defined.
for (const [name, variable] of tokens) {
  if (!new RegExp(`--${escape(variable)}:`).test(css)) problems.push(`--${variable} (for --color-${name}) is not defined in the built CSS`);
}

// 2. Base utilities used literally in source exist, with the token's colour.
const names = [...tokens.keys()].sort((a, b) => b.length - a.length).map(escape).join("|");
const used = new Map(); // utility -> first file
const pattern = new RegExp(`(?<=[\\s"'\`])(${UTILITIES.join("|")})-(${names})(?=[\\s"'\`])`, "g");
for (const dir of SOURCE_DIRS) {
  for (const file of walk(path.join(root, dir), (f) => /\.(ts|tsx)$/.test(f) && !/\.test\.tsx?$/.test(f))) {
    for (const m of readFileSync(file, "utf8").matchAll(pattern)) {
      if (!used.has(m[0])) used.set(m[0], path.relative(root, file));
    }
  }
}
for (const utility of REQUIRED) if (!used.has(utility)) used.set(utility, "(required)");

for (const [utility, file] of used) {
  const name = utility.slice(utility.indexOf("-") + 1); // the prefixes have no hyphen
  // The minifier may merge identical rules (`.a,.b{…}`), so match the selector in a list.
  const rule = new RegExp(`(?:^|[},])(?:[^{}]*,)?\\.${escape(utility)}(?:,[^{}]*)?\\{([^}]*)\\}`, "m").exec(css);
  if (!rule) {
    problems.push(`.${utility} (used in ${file}) has no rule in the built CSS`);
    continue;
  }
  const value = tokens.get(name);
  if (!rule[1].includes(`var(--${value})`) && !rule[1].includes(`var(--color-${name})`)) {
    problems.push(`.${utility} doesn't use its token (expected var(--${value})): {${rule[1]}}`);
  }
}

if (problems.length) {
  console.error(`check:css: ${problems.length} problem(s) in the production CSS:`);
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log(
  `OK: ${tokens.size} colour tokens defined; ${used.size} colour utilities used in source all present in ${cssFiles.length} built CSS files (incl. ${REQUIRED.join(", ")}).`,
);
