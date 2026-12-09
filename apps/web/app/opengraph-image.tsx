import { readFile } from "node:fs/promises";
import path from "node:path";
import { PRODUCT_NAME } from "@jobtechuko/shared";
import { ImageResponse } from "next/og";

// Social preview card (1200×630), generated at build time.
// ImageResponse can't read CSS variables, so these hex values mirror the design
// tokens in app/globals.css (primary, brand gradient, highlight). Keep in sync.
export const alt = `${PRODUCT_NAME}: build a job-ready, ATS-friendly resume in minutes`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const TOKENS = {
  brandFrom: "#0369a1",
  brandTo: "#4338ca",
  white: "#ffffff",
  highlight: "#fef3c7",
  highlightForeground: "#92400e",
};

// The app icon (scripts/build-brand-icons.py), inlined: assets/ isn't served from public/.
// Read at module level, as the Next.js docs do, so the image stays static (built once).
const iconSrc = `data:image/png;base64,${(await readFile(path.join(process.cwd(), "assets/brand/og-icon.png"))).toString("base64")}`;

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "72px 80px",
          backgroundImage: `linear-gradient(135deg, ${TOKENS.brandFrom}, ${TOKENS.brandTo})`,
          color: TOKENS.white,
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <img src={iconSrc} width={72} height={72} alt="" />
          <div style={{ fontSize: 48, fontWeight: 700 }}>{PRODUCT_NAME}</div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ fontSize: 72, fontWeight: 800, lineHeight: 1.05, maxWidth: 900 }}>
            Land your first job with a resume that gets read
          </div>
          <div style={{ fontSize: 32, opacity: 0.92, maxWidth: 900 }}>
            ATS-friendly resumes for final-year students and freshers in India.
          </div>
        </div>

        <div style={{ display: "flex" }}>
          <div
            style={{
              display: "flex",
              fontSize: 26,
              fontWeight: 700,
              padding: "10px 22px",
              borderRadius: 999,
              background: TOKENS.highlight,
              color: TOKENS.highlightForeground,
            }}
          >
            Free for students
          </div>
        </div>
      </div>
    ),
    size,
  );
}
