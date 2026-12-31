import { readFile } from "node:fs/promises";
import path from "node:path";
import { PRODUCT_NAME, PRODUCT_TAGLINE } from "@jobtechuko/shared";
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
// assets/ is never served from public/: the browser downloads none of the fonts.
// Literal paths (not a helper taking a name): a dynamic path makes Next trace the whole project.
const [logoSvg, regular, extraBold] = await Promise.all([
  // The official full logo (text as outlines), exactly as BrandLogo shows it.
  readFile(path.join(process.cwd(), "public/brand/logo-full-light.svg")),
  // The headline, subline and pill below the logo (scripts/build-og-fonts.py; OFL, see OFL.txt).
  readFile(path.join(process.cwd(), "assets/brand/PlusJakartaSans-Regular.ttf")),
  readFile(path.join(process.cwd(), "assets/brand/PlusJakartaSans-ExtraBold.ttf")),
]);

// The file pads its artwork (viewBox 0 0 1177 360, artwork 60 52 1065 256, as BrandLogo
// trims it). Crop the viewBox to the artwork; the drawing itself is untouched.
const LOGO_VIEWBOX = 'viewBox="0 0 1177 360"';
const LOGO = { width: 1065, height: 256 };
const logoText = logoSvg.toString("utf8");
if (!logoText.includes(LOGO_VIEWBOX)) throw new Error("logo-full-light.svg changed: update its viewBox here and in BrandLogo");
const logoSrc = `data:image/svg+xml;base64,${Buffer.from(
  logoText.replace(LOGO_VIEWBOX, `viewBox="60 52 ${LOGO.width} ${LOGO.height}"`),
).toString("base64")}`;
const LOGO_HEIGHT = 120; // the icon's height in the card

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
        {/* The official full logo: icon, name and tagline as outlines. */}
        <div style={{ display: "flex" }}>
          <img
            src={logoSrc}
            width={Math.round((LOGO.width * LOGO_HEIGHT) / LOGO.height)}
            height={LOGO_HEIGHT}
            alt=""
          />
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ fontSize: 56, fontWeight: 800, lineHeight: 1.1, letterSpacing: -1, maxWidth: 980 }}>
            A resume that gets read, for your first job or your next one
          </div>
          <div style={{ fontSize: 30, color: TOKENS.mutedForeground, maxWidth: 980 }}>
            ATS-friendly resumes for students, freshers and job switchers in India.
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
            Free · No card required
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
