import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { ButtonLink } from "@/components/button";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { ShowMore } from "@/components/show-more";
import { BrandGrid } from "@/features/brands/brand-card";
import { countFollowedBrands, getMyBrands } from "@/features/catalogue";
import { readCount, type RawQuery } from "@/lib/query";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("brands");
  return { title: t("title") };
}

export default async function MyBrandsPage({ searchParams }: { searchParams: Promise<RawQuery> }) {
  const raw = await searchParams;
  const count = readCount(raw);
  const [locale, t] = await Promise.all([getLocale(), getTranslations("brands")]);
  const [brands, total] = await Promise.all([getMyBrands(locale, count), countFollowedBrands()]);
  return (
    <div className="page">
      <PageHeader title={t("title")} intro={brands.items.length ? t("intro", { count: total }) : undefined}>
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          {brands.items.length > 0 && <ButtonLink href="/discover/brands" variant="quiet">{t("discover")}</ButtonLink>}
          <ButtonLink href="/add/brand" variant="quiet">{t("add")}</ButtonLink>
        </div>
      </PageHeader>
      {brands.items.length ? (
        <BrandGrid brands={brands.items} />
      ) : (
        <EmptyState title={t("emptyTitle")} text={t("emptyText")}>
          <ButtonLink href="/discover/brands">{t("discover")}</ButtonLink>
        </EmptyState>
      )}
      <ShowMore query={{}} shown={count} hasMore={brands.hasMore} />
    </div>
  );
}
