import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FilterTabs } from "@/components/filter-tabs";
import { JsonLd } from "@/components/json-ld";
import { Notice } from "@/components/notice";
import { SectionHeading } from "@/components/section-heading";
import { ShowMore } from "@/components/show-more";
import { BrandHero, HeroPhotos, HeroPhotosSkeleton } from "@/features/brands/brand-hero";
import { loadBrand } from "@/features/brands/load";
import { getBrandCategories, searchProducts } from "@/features/catalogue";
import { heroPhotos } from "@/features/products/hero-photos";
import { ProductCard } from "@/features/products/product-card";
import { CardsSkeleton, ProductGrid } from "@/features/products/product-grid";
import { SpreadList } from "@/features/products/spread-list";
import { ReportButton } from "@/features/reports/report-button";
import { getShopFor, type Store } from "@/features/stores/data";
import { shelfCount, Shelves, StorePhotos } from "@/features/stores/shelves";
import { ShopForSwitch } from "@/features/stores/shop-for-switch";
import { env } from "@/lib/env";
import { describePublicPage, summarize } from "@/lib/public-page";
import { readCount, readQuery, type RawQuery } from "@/lib/query";
import { getUserId } from "@/lib/session";

export const maxDuration = 30;

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<RawQuery> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [brand, locale, t] = await Promise.all([params.then(({ slug }) => loadBrand(slug)), getLocale(), getTranslations("brandPage")]);
  if (!brand) return {};
  if (!brand.isPublic) return { title: brand.name, robots: { index: false } };
  return {
    title: brand.name,
    ...describePublicPage({
      locale,
      path: `/brand/${brand.slug}`,
      title: brand.name,
      description: brand.description ? summarize(brand.description.text) : t("about", { brand: brand.name }),
    }),
  };
}

export default async function BrandPage({ params, searchParams }: Props) {
  const [{ slug }, raw, locale, t] = await Promise.all([params, searchParams, getLocale(), getTranslations("brandPage")]);
  const brand = await loadBrand(slug);
  if (!brand) notFound();
  const count = readCount(raw);
  const query = readQuery(raw, ["category"]);
  const [arrivals, products, sections, shopFor, userId] = await Promise.all([
    searchProducts(locale, { p_brand: slug, p_new_only: true, p_sort: "newest" }, 4),
    searchProducts(locale, { p_brand: slug, p_category: query.category, p_sort: "newest" }, count),
    getBrandCategories(locale, brand.id),
    getShopFor(),
    getUserId(),
  ]);
  // Without products of LAMMA's own, the brand's store shows what it has now.
  const stores: Store[] = !query.category && !products.items.length && brand.websiteUrl
    ? [{ id: brand.id, slug, name: brand.name, websiteUrl: brand.websiteUrl }] : [];
  const shelf = { stores, shopFor, count: readCount(raw, shelfCount) };
  // A single new item is already marked in the list below.
  const showArrivals = !query.category && arrivals.items.length > 1;

  return (
    <>
      {brand.isPublic && (
        <JsonLd
          data={{
            "@type": "Brand",
            name: brand.name,
            url: `${env.siteUrl}/${locale}/brand/${slug}`,
            ...(brand.logoUrl && { logo: env.siteUrl + brand.logoUrl }),
            ...(brand.description && { description: brand.description.text }),
            ...(brand.websiteUrl && { sameAs: brand.websiteUrl }),
          }}
        />
      )}
      {raw.from === "added" && brand.isFollowed && <div className="page py-6"><Notice tone="success">{t("added")}</Notice></div>}
      <BrandHero brand={brand} categories={sections.length > 1 ? [] : brand.categories}>
        {stores.length > 0 ? (
          <Suspense key={shopFor} fallback={<HeroPhotosSkeleton />}><StorePhotos {...shelf} /></Suspense>
        ) : (
          <HeroPhotos photos={heroPhotos(products.items)} />
        )}
      </BrandHero>
      <div className="page pt-12 lg:pt-16">
        {showArrivals && (
          <section className="mb-16 lg:mb-20">
            <SectionHeading title={t("arrivals")} />
            <ProductGrid products={arrivals.items} first />
          </section>
        )}
        <section>
          <div className="flex flex-wrap items-start justify-between gap-x-6">
            <SectionHeading title={t("products")} />
            {stores.length > 0 && userId && <div className="mb-5"><ShopForSwitch value={shopFor} /></div>}
          </div>
          {sections.length > 1 && (
            <FilterTabs
              label={t("categories")}
              tabs={[
                { key: "all", label: t("allCategories"), href: `/brand/${slug}`, current: !query.category },
                ...sections.map((section) => ({
                  key: section.id, label: section.name, href: { pathname: `/brand/${slug}`, query: { category: section.slug } }, current: query.category === section.slug,
                })),
              ]}
            />
          )}
          {stores.length > 0 ? (
            <Suspense key={shopFor} fallback={<CardsSkeleton />}><Shelves {...shelf} /></Suspense>
          ) : products.items.length ? (
            <SpreadList items={products.items} first={!showArrivals} card={(product, size, eager) => <ProductCard product={product} size={size} eager={eager} />} />
          ) : (
            <p className="border-t border-line py-8 text-text-muted">{t(query.category ? "noneInCategory" : "noProducts")}</p>
          )}
          <ShowMore query={query} shown={count} hasMore={products.hasMore} />
        </section>
        <div className="mt-14"><ReportButton kind="brand" id={brand.id} /></div>
      </div>
    </>
  );
}
