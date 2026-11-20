// robots.js — Next.js metadata route that generates /robots.txt
// Tells search-engine crawlers which parts of Etsydz they may crawl.
// See: https://nextjs.org/docs/app/api-reference/file-conventions/metadata/robots
import { headers } from "next/headers";

export default async function robots() {
  const h = await headers();
  const host = h.get("host");
  const proto = h.get("x-forwarded-proto") || "http";
  const siteUrl = (
    (host ? `${proto}://${host}` : "") ||
    (process.env.NEXT_PUBLIC_SITE_URL || "")
  ).replace(/\/$/, "");

  const rules = [
    {
      userAgent: "*",
      // Public storefront is open to crawlers.
      allow: "/",
      // Keep private, authenticated and API surfaces out of search indexes.
      disallow: [
        "/api/",
        "/admin",
        "/seller",
        "/account",
        "/messages",
        "/favorites",
        "/following",
        "/login",
        "/signup",
        "/forgot",
        "/recover",
        "/track",
        "/supabase-test",
      ],
    },
  ];

  const result = { rules };
  // Only advertise a sitemap when a canonical site URL is configured.
  if (siteUrl) {
    result.sitemap = `${siteUrl}/sitemap.xml`;
  }
  return result;
}
