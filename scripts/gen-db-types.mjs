// Generates Supabase TypeScript types for the linked project into packages/shared.
// Writes the file only on success, so a failed run never clobbers existing types.
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const out = "packages/shared/src/database.types.ts";
// Fixed command string (no user input). shell: true lets Windows resolve the supabase.cmd shim.
const result = spawnSync("supabase gen types typescript --remote --schema public", {
  encoding: "utf8",
  shell: true,
  stdio: ["ignore", "pipe", "pipe"],
  maxBuffer: 32 * 1024 * 1024,
});

if (result.status !== 0) {
  process.stderr.write(result.stdout ?? "");
  process.stderr.write(result.stderr ?? "");
  console.error(`\nType generation failed (exit ${result.status}). Did you run \`pnpm exec supabase link\`?`);
  process.exit(result.status ?? 1);
}

writeFileSync(out, result.stdout);
console.log(`Wrote ${out}`);
