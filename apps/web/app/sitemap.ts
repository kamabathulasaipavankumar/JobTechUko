import type { MetadataRoute } from "next";
import { env } from "@/lib/env";

/**
 * Public pages only. Legal placeholders (/privacy, /terms, /refund-policy,
 * /contact) are noindex until they have real content; add them here then.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = env.NEXT_PUBLIC_SITE_URL;
  return [
    { url: `${base}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${base}/signup`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${base}/login`, changeFrequency: "yearly", priority: 0.3 },
  ];
}
