import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    // Bills say noindex themselves, which crawlers only see if they may open the page.
    rules: { userAgent: "*", disallow: "/api/" },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
