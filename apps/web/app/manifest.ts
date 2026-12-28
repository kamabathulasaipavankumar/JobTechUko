import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { jobsEnabled } from "@/lib/jobs-enabled";

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  await connection();
  return {
    name: "JobTechUko",
    short_name: "JobTechUko",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    theme_color: "#f8fafc",
    background_color: "#ffffff",
    icons: [
      { src: "/icon.png", sizes: "192x192", type: "image/png" },
      { src: "/brand/icon.svg", sizes: "512x512", type: "image/svg+xml" },
    ],
    ...(jobsEnabled() ? {
      share_target: {
        action: "/jobs/share",
        method: "POST",
        enctype: "application/x-www-form-urlencoded",
        params: { title: "title", text: "text", url: "url" },
      } as const,
    } : {}),
  };
}
