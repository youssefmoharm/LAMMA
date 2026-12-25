import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { ButtonLink } from "@/components/button";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { BrandList } from "@/features/brands/brand-list";
import { getFollowedBrands } from "@/features/catalogue";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("brands");
  return { title: t("title") };
}

export default async function MyBrandsPage() {
  const [locale, t] = await Promise.all([getLocale(), getTranslations("brands")]);
  const { brands, total } = await getFollowedBrands(locale);
  return (
    <div className="page">
      <PageHeader title={t("title")} intro={total ? t("intro", { count: total }) : undefined} />
      {total ? (
        <BrandList brands={brands} followed={new Set(brands.map((brand) => brand.id))} />
      ) : (
        <EmptyState title={t("emptyTitle")} text={t("emptyText")}>
          <ButtonLink href="/discover">{t("discover")}</ButtonLink>
        </EmptyState>
      )}
    </div>
  );
}
