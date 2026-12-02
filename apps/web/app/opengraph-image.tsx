import { ImageResponse } from "next/og";

// Social preview card (1200×630), generated at build time.
// ImageResponse can't read CSS variables, so these hex values mirror the design
// tokens in app/globals.css (primary, brand gradient, highlight). Keep in sync.
export const alt = "Resumora: build a job-ready, ATS-friendly resume in minutes";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const TOKENS = {
  brandFrom: "#0369a1",
  brandTo: "#4338ca",
  white: "#ffffff",
  highlight: "#fef3c7",
  highlightForeground: "#92400e",
};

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
          <div
            style={{
              width: 72,
              height: 72,
              borderRadius: 18,
              background: TOKENS.white,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke={TOKENS.brandFrom} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
              <path d="M14 3v5h5" />
              <path d="m9 14 2 2 4-4" />
            </svg>
          </div>
          <div style={{ fontSize: 48, fontWeight: 700 }}>Resumora</div>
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
