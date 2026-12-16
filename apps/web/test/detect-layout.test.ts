import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { jakeStylePdf } from "./fixtures/import/fixtures";

// Spawns Node, which compiles the TypeScript extractor (jiti): ~2 s alone, over 5 s under a
// full parallel `pnpm test`, hence 30 s.
it("prints only layout observations and section titles for a local PDF", () => {
  const dir = mkdtempSync(join(tmpdir(), "layout-cli-"));
  try {
    const path = join(dir, "synthetic student.pdf");
    const bytes = jakeStylePdf();
    writeFileSync(path, bytes);
    const result = spawnSync(process.execPath, ["../../scripts/detect-layout.mjs", path], {
      // Only PATH (no app env files or keys); NODE_ENV is required by the ProcessEnv type.
      env: { PATH: process.env.PATH, NODE_ENV: "test" }, encoding: "utf8",
    });
    expect(result.error).toBeUndefined();
    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(result.stdout).toContain("TECHNICAL SKILLS");
    expect(result.stdout).toMatch(/headingWeight\s+0%\s+omitted — unsupported/);
    expect(result.stdout).toMatch(/headerAlign\s+100%\s+center/);
    expect(result.stdout).not.toMatch(/demo|000000|Bengaluru|Campus|calendar|Python|2025|Intern/i);
    expect([...readFileSync(path)]).toEqual([...bytes]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}, 30_000);
