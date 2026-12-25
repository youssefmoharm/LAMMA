import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { ButtonLink } from "@/components/button";
import { EmptyState } from "@/components/empty-state";
import { Notice } from "@/components/notice";
import { PageHeader } from "@/components/page-header";
import { ShowMore } from "@/components/show-more";
import { BrandGrid } from "@/features/brands/brand-card";
import { countFollowedBrands, getMyBrands, getPendingBrands } from "@/features/catalogue";
import { readCount, type RawQuery } from "@/lib/query";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("brands");
  return { title: t("title") };
}

export default async function MyBrandsPage({ searchParams }: { searchParams: Promise<RawQuery> }) {
  const raw = await searchParams;
  const count = readCount(raw);
  const [locale, t] = await Promise.all([getLocale(), getTranslations("brands")]);
  const [brands, total, pending] = await Promise.all([getMyBrands(locale, count), countFollowedBrands(), getPendingBrands()]);
  return (
    <div className="page">
      <PageHeader title={t("title")} intro={brands.items.length ? t("intro", { count: total }) : undefined}>
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          {brands.items.length > 0 && <ButtonLink href="/discover/brands" variant="quiet">{t("discover")}</ButtonLink>}
          <ButtonLink href="/add/brand" variant="quiet">{t("add")}</ButtonLink>
        </div>
      </PageHeader>
      {raw.from === "sent" && <div className="mb-8"><Notice tone="success">{t("sent")}</Notice></div>}
      {brands.items.length ? (
        <BrandGrid brands={brands.items} />
      ) : (
        <EmptyState title={t("emptyTitle")} text={t("emptyText")}>
          <ButtonLink href="/discover/brands">{t("discover")}</ButtonLink>
        </EmptyState>
      )}
      <ShowMore query={{}} shown={count} hasMore={brands.hasMore} />
      {pending.length > 0 && (
        <section className="mt-16 max-w-2xl">
          <h2 className="text-section font-semibold">{t("pending")}</h2>
          <p className="mt-1 text-text-muted">{t("pendingText")}</p>
          <ul className="mt-4 divide-y divide-line border-y border-line">
            {pending.map((brand) => (
              <li key={brand.id} className="flex min-h-13 flex-wrap items-center justify-between gap-x-6 py-2">
                <bdi className="font-semibold">{brand.name}</bdi>
                <bdi dir="ltr" className="text-text-muted">{brand.domain}</bdi>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
