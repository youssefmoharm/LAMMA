import { ArrowUpRight, BadgeCheck } from "lucide-react";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { JsonLd } from "@/components/json-ld";
import { Notice } from "@/components/notice";
import { SectionHeading } from "@/components/section-heading";
import { ShowMore } from "@/components/show-more";
import { BrandLogo } from "@/features/brands/brand-logo";
import { FollowButton } from "@/features/brands/follow-button";
import { loadBrand } from "@/features/brands/load";
import { searchProducts } from "@/features/catalogue";
import { CardsSkeleton, ProductGrid } from "@/features/products/product-grid";
import { getShopFor, type Store } from "@/features/stores/data";
import { shelfCount, Shelves } from "@/features/stores/shelves";
import { ShopForSwitch } from "@/features/stores/shop-for-switch";
import { ReportButton } from "@/features/reports/report-button";
import { ShareButton } from "@/features/share/share-button";
import { Link } from "@/i18n/navigation";
import { env } from "@/lib/env";
import { describePublicPage, summarize } from "@/lib/public-page";
import { readCount, type RawQuery } from "@/lib/query";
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
  const [arrivals, products, shopFor, userId] = await Promise.all([
    searchProducts(locale, { p_brand: slug, p_new_only: true, p_sort: "newest" }, 4),
    searchProducts(locale, { p_brand: slug, p_sort: "newest" }, count),
    getShopFor(),
    getUserId(),
  ]);
  // Without products of LAMMA's own, the brand's store shows what it has now.
  const store: Store | null = !products.items.length && brand.websiteUrl
    ? { id: brand.id, slug, name: brand.name, names: brand.name, websiteUrl: brand.websiteUrl } : null;
  // A single new item is already marked in the list below.
  const showArrivals = arrivals.items.length > 1;

  return (
    <div className="page">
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
      {raw.from === "added" && brand.isFollowed && <div className="pt-6"><Notice tone="success">{t("added")}</Notice></div>}
      <header className="grid gap-6 pt-10 pb-12 sm:pt-16 md:grid-cols-[auto_1fr_auto] md:gap-10">
        <BrandLogo brand={brand} className="size-24 text-4xl md:size-32 md:text-5xl" />
        <div className="min-w-0 max-w-2xl">
          <h1 className="display text-display [overflow-wrap:anywhere]"><bdi>{brand.name}</bdi></h1>
          <p className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-text-muted">
            {brand.isEgyptian && <span>{t("egyptian")}</span>}
            {brand.isVerified ? (
              <span className="inline-flex items-center gap-1.5"><BadgeCheck className="size-4 text-success" aria-hidden="true" />{t("verified")}</span>
            ) : (
              <span>{t("unverified")}</span>
            )}
            {brand.websiteUrl && (
              <a
                href={brand.websiteUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={t("website", { brand: brand.name })}
                className="inline-flex min-h-11 items-center gap-0.5 underline decoration-line decoration-2 underline-offset-4 hover:text-text"
              >
                <bdi dir="ltr">{new URL(brand.websiteUrl).hostname.replace(/^www\./, "")}</bdi>
                <ArrowUpRight className="size-4 rtl:-scale-x-100" aria-hidden="true" />
              </a>
            )}
          </p>
          {brand.description && (
            <p lang={brand.description.lang} dir="auto" className="mt-4 text-lg whitespace-pre-line">{brand.description.text}</p>
          )}
          {brand.categories.length > 0 && (
            <ul aria-label={t("categories")} className="mt-4 flex flex-wrap gap-x-5">
              {brand.categories.map((category) => (
                <li key={category.id}>
                  <Link href={{ pathname: "/discover", query: { category: category.slug } }} className="inline-flex min-h-11 items-center font-semibold text-brand hover:underline hover:underline-offset-4">
                    {category.name}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="flex flex-wrap items-start gap-3 md:flex-col md:items-stretch md:pt-3">
          <FollowButton brand={brand} />
          {brand.isPublic && <ShareButton link={`/${locale}/brand/${slug}`} title={brand.name} />}
        </div>
      </header>
      {showArrivals && (
        <section className="mb-16">
          <SectionHeading title={t("arrivals")} />
          <ProductGrid products={arrivals.items} first />
        </section>
      )}
      <section>
        <div className="flex flex-wrap items-start justify-between gap-x-6">
          <SectionHeading title={t("products")} />
          {store && userId && <div className="mb-5"><ShopForSwitch value={shopFor} /></div>}
        </div>
        {store ? (
          <Suspense key={shopFor} fallback={<CardsSkeleton />}><Shelves stores={[store]} shopFor={shopFor} count={readCount(raw, shelfCount)} /></Suspense>
        ) : products.items.length ? (
          <ProductGrid products={products.items} first={!showArrivals} />
        ) : (
          <p className="border-t border-line py-8 text-text-muted">{t("noProducts")}</p>
        )}
        <ShowMore query={{}} shown={count} hasMore={products.hasMore} />
      </section>
      <div className="mt-14"><ReportButton kind="brand" id={brand.id} /></div>
    </div>
  );
}
