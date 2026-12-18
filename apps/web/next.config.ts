import type { NextConfig } from "next";

/**
 * Baseline security headers for every route (security review S4).
 * A full script CSP (with nonces) is planned for later; for now we only lock
 * down framing (clickjacking), MIME sniffing, referrers and powerful features.
 */
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  // The PDF route reads the TTFs from packages/templates/fonts at runtime;
  // ship them with the serverless function (paths are relative to apps/web).
  // Without this, the route works locally but fails on Vercel ("Resume fonts not found").
  outputFileTracingIncludes: {
    // Every resume font (TTF) and its licence; a request registers only the one it uses.
    "/api/resume/[id]/pdf": ["../../packages/templates/fonts/**/*.ttf", "../../packages/templates/fonts/**/OFL.txt"],
    "/api/resume/[id]/cover-letter/pdf": ["../../packages/templates/fonts/**/*.ttf", "../../packages/templates/fonts/**/OFL.txt"],
    "/api/resume/[id]/cover-letter/docx": ["../../packages/templates/fonts/**/*.ttf", "../../packages/templates/fonts/**/OFL.txt"],
  },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
