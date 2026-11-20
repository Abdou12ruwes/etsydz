// sitemap.js — Next.js metadata route that generates /sitemap.xml
// Lists the public pages we want search engines to index.
import { headers } from "next/headers";
import { getSupabaseClient } from "@/lib/supabaseClient";

export default async function sitemap() {
  const h = await headers();
  const host = h.get("host");
  const proto = h.get("x-forwarded-proto") || "http";
  const siteUrl = (
    (host ? `${proto}://${host}` : "") ||
    (process.env.NEXT_PUBLIC_SITE_URL || "")
  ).replace(/\/$/, "");
  if (!siteUrl) return [];

  const now = new Date();
  const entries = [];

  // Static public pages.
  const staticPages = [
    { path: "/", changeFrequency: "daily", priority: 1 },
    { path: "/products", changeFrequency: "daily", priority: 0.9 },
    { path: "/stores", changeFrequency: "weekly", priority: 0.8 },
    { path: "/categories", changeFrequency: "weekly", priority: 0.8 },
    { path: "/about", changeFrequency: "monthly", priority: 0.6 },
    { path: "/sell", changeFrequency: "monthly", priority: 0.6 },
  ];
  for (const p of staticPages) {
    entries.push({
      url: `${siteUrl}${p.path}`,
      lastModified: now,
      changeFrequency: p.changeFrequency,
      priority: p.priority,
    });
  }

  // Dynamic product pages (published only).
  const supabase = getSupabaseClient();
  if (supabase) {
    try {
      const { data: products } = await supabase
        .from("products")
        .select("slug,updated_at")
        .eq("status", "published")
        .is("deleted_at", null)
        .eq("is_archived", false)
        .limit(5000);
      for (const p of products || []) {
        if (!p?.slug) continue;
        entries.push({
          url: `${siteUrl}/products/${p.slug}`,
          lastModified: p.updated_at ? new Date(p.updated_at) : now,
          changeFrequency: "weekly",
          priority: 0.7,
        });
      }
    } catch {
      // Keep sitemap generation resilient if Supabase is unavailable.
    }

    // Dynamic store pages (approved sellers only).
    try {
      const { data: stores } = await supabase
        .from("public_sellers")
        .select("slug")
        .limit(5000);
      for (const s of stores || []) {
        if (!s?.slug) continue;
        entries.push({
          url: `${siteUrl}/stores/${s.slug}`,
          lastModified: now,
          changeFrequency: "weekly",
          priority: 0.7,
        });
      }
    } catch {
      // Keep sitemap generation resilient if Supabase is unavailable.
    }
  }

  return entries;
}
