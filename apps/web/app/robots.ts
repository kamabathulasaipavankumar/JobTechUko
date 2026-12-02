import type { MetadataRoute } from "next";
import { env } from "@/lib/env";

/** Public marketing pages are crawlable; the signed-in app and auth callbacks are not. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/dashboard", "/resume/", "/auth/", "/api/"],
    },
    sitemap: `${env.NEXT_PUBLIC_SITE_URL}/sitemap.xml`,
  };
}
