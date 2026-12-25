import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { BrandList } from "@/features/brands/brand-list";
import { getBrands, getFollowedBrandIds } from "@/features/catalogue";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("discover");
  return { title: t("title") };
}

export default async function DiscoverPage() {
  const [locale, t] = await Promise.all([getLocale(), getTranslations("discover")]);
  const [brands, followed] = await Promise.all([getBrands(locale), getFollowedBrandIds()]);
  return (
    <div className="page">
      <PageHeader title={t("title")} intro={brands.length ? t("intro") : undefined} />
      {brands.length ? (
        <BrandList brands={brands} followed={followed} />
      ) : (
        <EmptyState title={t("emptyTitle")} text={t("emptyText")} />
      )}
    </div>
  );
}
