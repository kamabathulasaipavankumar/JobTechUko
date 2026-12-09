import { readFile } from "node:fs/promises";
import path from "node:path";
import { PRODUCT_NAME, PRODUCT_NAME_PARTS, PRODUCT_TAGLINE } from "@jobtechuko/shared";
import { ImageResponse } from "next/og";

// Social preview card (1200×630), generated at build time.
// ImageResponse can't read CSS variables, so these hex values mirror the light-theme
// design tokens in app/globals.css (foreground, brand-accent, muted-foreground,
// highlight, border). Keep in sync.
export const alt = `${PRODUCT_NAME}: ${PRODUCT_TAGLINE}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const TOKENS = {
  paper: "#ffffff",
  border: "#e2e8f0",
  foreground: "#0f172a",
  brandAccent: "#2563eb",
  mutedForeground: "#475569",
  highlight: "#fef3c7",
  highlightForeground: "#92400e",
};

// Read at module level, as the Next.js docs do, so the image stays static (built once).
// assets/ is never served from public/: the browser downloads none of these.
const asset = (file: string) => readFile(path.join(process.cwd(), "assets/brand", file));
const [icon, regular, extraBold] = await Promise.all([
  asset("og-icon.png"), // scripts/build-brand-icons.py
  asset("PlusJakartaSans-Regular.ttf"), // scripts/build-og-fonts.py (OFL, see OFL.txt)
  asset("PlusJakartaSans-ExtraBold.ttf"),
]);
const iconSrc = `data:image/png;base64,${icon.toString("base64")}`;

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
          padding: "64px 80px",
          background: TOKENS.paper,
          borderBottom: `12px solid ${TOKENS.brandAccent}`,
          color: TOKENS.foreground,
          fontFamily: "Plus Jakarta Sans",
        }}
      >
        {/* The "full" logo: icon, two-colour name, tagline (as BrandLogo draws it). */}
        <div style={{ display: "flex", alignItems: "center", gap: 28 }}>
          <img src={iconSrc} width={120} height={120} alt="" style={{ borderRadius: 26 }} />
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {/*
              The whole name in blue, with "JobTech" drawn over it in dark from the same origin.
              next/og leaves a ~6px gap between two side-by-side text boxes; one text run
              plus an exact overlay keeps the name's real spacing.
            */}
            <div
              style={{
                display: "flex",
                position: "relative",
                fontSize: 76,
                fontWeight: 800,
                lineHeight: 1,
                color: TOKENS.brandAccent,
              }}
            >
              {PRODUCT_NAME}
              <div style={{ display: "flex", position: "absolute", left: 0, top: 0, color: TOKENS.foreground }}>
                {PRODUCT_NAME_PARTS[0]}
              </div>
            </div>
            <div style={{ fontSize: 30, color: TOKENS.mutedForeground }}>{PRODUCT_TAGLINE}</div>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ fontSize: 56, fontWeight: 800, lineHeight: 1.1, letterSpacing: -1, maxWidth: 980 }}>
            Land your first job with a resume that gets read
          </div>
          <div style={{ fontSize: 30, color: TOKENS.mutedForeground, maxWidth: 980 }}>
            ATS-friendly resumes for final-year students and freshers in India.
          </div>
        </div>

        <div style={{ display: "flex" }}>
          <div
            style={{
              display: "flex",
              fontSize: 26,
              fontWeight: 800,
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
    {
      ...size,
      fonts: [
        { name: "Plus Jakarta Sans", data: regular, weight: 400, style: "normal" },
        { name: "Plus Jakarta Sans", data: extraBold, weight: 800, style: "normal" },
      ],
    },
  );
}
