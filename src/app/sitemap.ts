import type { MetadataRoute } from "next";
import { connectToDatabase } from "@/lib/db";
import { Category, Product } from "@/models";

export const dynamic = "force-dynamic";

function getSiteUrl(): string {
  const raw = process.env.APP_URL?.trim() || "https://www.drnambiars.com";
  return raw.replace(/\/+$/, "");
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getSiteUrl();
  const now = new Date();

  const staticEntries: MetadataRoute.Sitemap = [
    { url: `${siteUrl}/`, lastModified: now, changeFrequency: "weekly", priority: 1.0 },
    { url: `${siteUrl}/catalog`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${siteUrl}/about`, lastModified: now, changeFrequency: "monthly", priority: 0.5 },
    { url: `${siteUrl}/contact`, lastModified: now, changeFrequency: "monthly", priority: 0.5 },
    { url: `${siteUrl}/grievance`, lastModified: now, changeFrequency: "monthly", priority: 0.4 },
    { url: `${siteUrl}/privacy`, lastModified: now, changeFrequency: "monthly", priority: 0.3 },
    { url: `${siteUrl}/terms`, lastModified: now, changeFrequency: "monthly", priority: 0.3 },
    { url: `${siteUrl}/shipping`, lastModified: now, changeFrequency: "monthly", priority: 0.4 },
    { url: `${siteUrl}/returns`, lastModified: now, changeFrequency: "monthly", priority: 0.4 },
  ];

  try {
    await connectToDatabase();
    const [categories, products] = await Promise.all([
      Category.find({ isActive: true }).select({ slug: 1, updatedAt: 1 }).lean(),
      Product.find({ status: "published", isActive: true })
        .select({ slug: 1, updatedAt: 1 })
        .lean(),
    ]);

    const categoryEntries: MetadataRoute.Sitemap = categories.map((cat) => ({
      url: `${siteUrl}/catalog?category=${encodeURIComponent(cat.slug)}`,
      lastModified: cat.updatedAt ?? now,
      changeFrequency: "weekly",
      priority: 0.8,
    }));

    const productEntries: MetadataRoute.Sitemap = products.map((prod) => ({
      url: `${siteUrl}/products/${encodeURIComponent(prod.slug)}`,
      lastModified: prod.updatedAt ?? now,
      changeFrequency: "weekly",
      priority: 0.85,
    }));

    return [...staticEntries, ...categoryEntries, ...productEntries];
  } catch {
    return staticEntries;
  }
}
