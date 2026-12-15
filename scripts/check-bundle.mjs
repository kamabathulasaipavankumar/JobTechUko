#!/usr/bin/env node
// Usage: pnpm check:bundle   (run after `pnpm build`)
//
// Guards against a production-only minifier bug: a module-level object
// literal (`const X = { ... }`) can be split into separate variables while an
// inlined function still references `X` by name, so the browser throws
// "ReferenceError: X is not defined" although typecheck, build and unit tests
// pass. Minified chunks should never contain our source-level constant names,
// so any surviving name is reported. Fix: wrap the object in Object.freeze(...).
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE_DIRS = ["apps/web/app", "apps/web/components", "apps/web/lib", "packages/shared/src", "packages/templates/src"];
const BUNDLE_DIRS = ["apps/web/.next/static/chunks", "apps/web/.next/server"];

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

// 1. Module-level object-literal constants in our source (excluding tests).
const names = new Map(); // name -> file
for (const dir of SOURCE_DIRS) {
  for (const file of walk(path.join(root, dir), (f) => /\.(ts|tsx)$/.test(f) && !/\.test\.tsx?$/.test(f))) {
    const src = readFileSync(file, "utf8");
    for (const m of src.matchAll(/^(?:export\s+)?const\s+([A-Za-z_$][\w$]*)\s*(?::[^=]+)?=\s*(?:Object\.freeze\(\s*)?\{/gm)) {
      // Only distinctive names: UPPER_SNAKE with an underscore (CLASSIC_PAPER,
      // SECTION_TITLE) or camelCase (sampleResume). Plain words like `metadata`,
      // `duration` or `styles` also occur in libraries and class strings.
      const distinctive = /^[A-Z][A-Z0-9]*(_[A-Z0-9]+)+$/.test(m[1]) || /^[a-z]+[A-Z][A-Za-z0-9]+$/.test(m[1]);
      if (distinctive && m[1].length >= 8) names.set(m[1], path.relative(root, file));
    }
  }
}

// 2. Bare identifiers with those names in built JS (not property keys, member names or strings).
const chunks = BUNDLE_DIRS.flatMap((d) => walk(path.join(root, d), (f) => f.endsWith(".js")));
if (chunks.length === 0) {
  console.error("No built chunks found. Run `pnpm build` first.");
  process.exit(1);
}

// Inspect browser assets separately. Never print key values or source excerpts on a match.
const assets = walk(path.join(root, "apps/web/.next/static"), (file) => /\.(js|map|css)$/.test(file));
if (!assets.length) throw new Error("No browser assets found");
for (const asset of assets) {
  const source = readFileSync(asset, "utf8");
  if (/SUPABASE_SECRET_KEY|SUPABASE_SERVICE_ROLE_KEY|sb_secret_[a-zA-Z0-9_-]+/.test(source)) {
    throw new Error(`Server credential marker in browser asset ${path.relative(root, asset)}`);
  }
}
console.log(`Checked ${assets.length} browser assets for Supabase secret markers.`);

const problems = [];
for (const chunk of chunks) {
  const code = readFileSync(chunk, "utf8");
  for (const [name, file] of names) {
    const re = new RegExp(`(?<![\\w$.'"\`-])${name.replace(/\$/g, "\\$")}(?![\\w$'"\`]|\\s*:)`, "g");
    const hit = re.exec(code);
    if (hit) {
      problems.push(
        `${name} (declared in ${file}) appears as a bare identifier in ${path.relative(root, chunk)}: …${code.slice(Math.max(0, hit.index - 60), hit.index + 60)}…`,
      );
    }
  }
}

console.log(`Checked ${names.size} object-literal constants against ${chunks.length} built chunks.`);
if (problems.length > 0) {
  console.error(`\n${problems.length} possible unbound reference(s); wrap the object in Object.freeze(...):\n`);
  for (const p of problems) console.error(`- ${p}\n`);
  process.exit(1);
}
console.log("OK: no source-level object constant names survive in production bundles.");
