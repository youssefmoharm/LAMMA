import { locales } from "@lamma/core/locales";
import type { MetadataRoute } from "next";
import { env } from "@/lib/env";
import { privateSections } from "@/lib/sections";

/** Private pages only lead a crawler to the sign-in form, and so does every link that comes back to a page. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", "/*?*next=", ...locales.flatMap((locale) => privateSections.map((section) => `/${locale}/${section}`))],
    },
    sitemap: `${env.siteUrl}/sitemap.xml`,
  };
}
