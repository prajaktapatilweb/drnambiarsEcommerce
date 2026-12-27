import type { MetadataRoute } from "next";

function getSiteUrl(): string {
  const raw = process.env.APP_URL?.trim() || "https://www.drnambiars.com";
  return raw.replace(/\/+$/, "");
}

export default function robots(): MetadataRoute.Robots {
  const siteUrl = getSiteUrl();
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/admin", "/account", "/cart", "/checkout", "/api"],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
