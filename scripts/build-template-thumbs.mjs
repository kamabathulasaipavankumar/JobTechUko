// Builds the template picker's static thumbnails (apps/web/public/templates/<id>.webp):
// the synthetic resume rendered as a PDF in that template (its own section order),
// the top 794×562 page px (a 24:17 crop) rasterized and saved as a 480×340 WebP.
//
//   node scripts/build-template-thumbs.mjs professional clean compact
//
// The "Experienced" group uses the fictional experienced resume, every other group
// the fictional student sample. Needs pdftoppm (poppler) and python3 with Pillow.
// Writes only the thumbnails named on the command line.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";

const root = fileURLToPath(new URL("..", import.meta.url));
const load = createJiti(import.meta.url, {
  fsCache: false,
  jsx: { runtime: "automatic" },
  alias: {
    "@jobtechuko/shared": join(root, "packages/shared/src/index.ts"),
    "@jobtechuko/templates": join(root, "packages/templates/src/index.tsx"),
  },
});

const ids = process.argv.slice(2);
if (ids.length === 0) {
  console.error("Name the templates to rebuild, e.g. professional clean compact");
  process.exit(1);
}

const shared = await load.import("@jobtechuko/shared");
const { renderResumePdf } = await load.import(join(root, "packages/templates/src/pdf.tsx"));
const experienced = new Set(shared.TEMPLATE_GROUPS.find(([group]) => group === "Experienced")[1]);
const dir = mkdtempSync(join(tmpdir(), "template-thumbs-"));
try {
  for (const id of ids) {
    if (!shared.TEMPLATE_IDS.includes(id)) throw new Error(`Unknown template: ${id}`);
    const base = shared.ResumeSchema.parse(experienced.has(id) ? shared.experiencedResume : shared.sampleResume);
    const resume = { ...base, meta: shared.newResumeMeta(id) };
    const pdf = join(dir, `${id}.pdf`);
    writeFileSync(pdf, await renderResumePdf(resume));
    // A4 is 595.28 pt = 794 px wide; 96 dpi gives page px, 2× for a sharp downscale.
    execFileSync("pdftoppm", ["-png", "-r", "192", "-f", "1", "-l", "1", "-singlefile", pdf, join(dir, id)]);
    const out = join(root, "apps/web/public/templates", `${id}.webp`);
    execFileSync("python3", ["-I", "-c", [
      "import sys",
      "from PIL import Image",
      "img = Image.open(sys.argv[1]).convert('RGB')",
      "w = img.width",
      "crop = img.crop((0, 0, w, round(w * 17 / 24)))",
      "crop.resize((480, 340), Image.LANCZOS).save(sys.argv[2], 'WEBP', quality=90, method=6)",
    ].join("\n"), join(dir, `${id}.png`), out]);
    console.log(`wrote ${out}`);
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
