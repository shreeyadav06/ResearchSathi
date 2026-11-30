import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  const lastModified = new Date("2026-11-30");
  return [
    { url: `${baseUrl}/`, lastModified, changeFrequency: "weekly", priority: 1.0 },
    { url: `${baseUrl}/app`, lastModified, changeFrequency: "weekly", priority: 0.9 },
    { url: `${baseUrl}/projects`, lastModified, changeFrequency: "weekly", priority: 0.8 },
    { url: `${baseUrl}/corpus-search`, lastModified, changeFrequency: "weekly", priority: 0.8 },
    { url: `${baseUrl}/pricing`, lastModified, changeFrequency: "monthly", priority: 0.7 },
    { url: `${baseUrl}/cross-lingual-model-evaluation`, lastModified, changeFrequency: "monthly", priority: 0.6 },
    { url: `${baseUrl}/extracted-prisma-tasks`, lastModified, changeFrequency: "monthly", priority: 0.6 },
    { url: `${baseUrl}/session-history`, lastModified, changeFrequency: "weekly", priority: 0.5 },
  ];
}
