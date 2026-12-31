import { locales } from "@lamma/core/locales";
import type { MetadataRoute } from "next";
import { unstable_cache } from "next/cache";
import { listPublicPages } from "@/features/catalogue";
import { env } from "@/lib/env";

// Never made during a build, which may not reach the database.
export const dynamic = "force-dynamic";

const getPages = unstable_cache(listPublicPages, ["sitemap"], { revalidate: 3600 });

const at = (locale: string, path: string) => `${env.siteUrl}/${locale}${path}`;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages: { path: string; updatedAt?: string }[] = [{ path: "" }, { path: "/discover" }, { path: "/discover/brands" }, { path: "/privacy" }, { path: "/terms" }, ...(await getPages())];
  return pages.flatMap(({ path, updatedAt }) =>
    locales.map((locale) => ({
      url: at(locale, path),
      lastModified: updatedAt,
      alternates: { languages: { ar: at("ar", path), en: at("en", path), "x-default": at("ar", path) } },
    })),
  );
}
