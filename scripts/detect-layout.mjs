// Local developer tool only. Load the same TypeScript extractor as the web app
// without starting Next, reading app env files, or calling an import endpoint.
import { open } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";

// Only transpile the modules used by the extractor in this fresh process.
const load = createJiti(import.meta.url, {
  fsCache: false,
  alias: {
    "@jobtechuko/shared": fileURLToPath(new URL("./detect-layout/shared.ts", import.meta.url)),
    "@jobtechuko/templates": fileURLToPath(new URL("./detect-layout/templates.ts", import.meta.url)),
  },
});
const percent = n => Math.round(n * 100) + "%";

async function inspect(path) {
  const { RESUME_UPLOAD_MAX_BYTES } = await load.import("@jobtechuko/shared");
  const { extractResumeText } = await load.import("../apps/web/lib/import/extract.ts");
  const { sniffResumeFile } = await load.import("../apps/web/lib/import/sniff.ts");
  const file = await open(path, "r");
  try {
    const stat = await file.stat();
    if (!stat.isFile() || stat.size > RESUME_UPLOAD_MAX_BYTES) throw new Error();
    const bytes = new Uint8Array(await file.readFile());
    if (sniffResumeFile(bytes) !== "pdf") throw new Error();
    return (await extractResumeText(bytes)).layout;
  } finally {
    await file.close();
  }
}

function report(layout) {
  if ("reason" in layout) return "No profile — " + layout.reason;
  const { v, overall, evidence, options } = layout.profile;
  const lines = [`originalLayout v${v}   Overall confidence ${percent(overall)}`,
    "Property           Confidence   Value / reason for omission"];
  for (const [key, { confidence, reason }] of Object.entries(evidence)) {
    const value = options[key];
    const cells = reason ? ["omitted — " + reason]
      : key === "sectionTitles" ? Object.entries(value).map(([section, title]) => section + " → " + title)
      : [Array.isArray(value) ? value.join(" → ") : String(value)];
    lines.push(key.padEnd(19) + percent(confidence).padEnd(13) + cells.join("\n" + " ".repeat(32)));
  }
  return lines.join("\n");
}

if (process.argv.length !== 3) {
  console.error("Usage: pnpm detect-layout <path-to.pdf>");
  process.exitCode = 1;
} else {
  // Parser diagnostics and errors can contain arbitrary PDF strings.
  for (const method of ["log", "info", "warn", "debug", "error"]) console[method] = () => {};
  try {
    process.stdout.write(report(await inspect(process.argv[2])) + "\n");
  } catch {
    process.stderr.write("Cannot inspect PDF. Check the file, permissions and import limits.\n");
    process.exitCode = 1;
  }
}
