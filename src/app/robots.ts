import type { MetadataRoute } from "next";

import { siteUrl } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  const privatePaths = ["/kabinet", "/admin", "/sotish", "/kirish", "/api/"];
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          ...privatePaths,
          ...["ru", "en"].flatMap((l) => privatePaths.filter((p) => p !== "/api/").map((p) => `/${l}${p}`)),
        ],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  };
}
