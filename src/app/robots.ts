import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/backend/lib/constants";

/**
 * Public crawler rules. The writer's desk and API are not indexable; the
 * sitemap is published at `/sitemap.xml`.
 */
export default function robots(): MetadataRoute.Robots {
  const baseUrl = getSiteUrl();

  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/dashboard", "/api"],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
