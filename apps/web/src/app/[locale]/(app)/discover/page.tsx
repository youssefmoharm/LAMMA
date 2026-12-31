import type { Metadata } from "next";
import type { Locale } from "@lamma/core/locales";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { ButtonLink } from "@/components/button";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { SectionHeading } from "@/components/section-heading";
import { ShowMore } from "@/components/show-more";
import { BrandGrid } from "@/features/brands/brand-card";
import {
  getCategories,
  getPopularBrands,
  getPopularProducts,
  getShopCategories,
  listBrands,
  searchProducts,
} from "@/features/catalogue";
import { FilterBar, type Filter } from "@/features/discover/filter-bar";
import { LiveProducts, LiveSkeleton } from "@/features/discover/live-products";
import { ProductGrid } from "@/features/products/product-grid";
import { ProductImage } from "@/features/products/product-image";
import { getDiscoverBrands, getShopFor, wishFor, type DiscoverBrand } from "@/features/stores/data";
import { shelfCount } from "@/features/stores/shelves";
import { ShopForSwitch } from "@/features/stores/shop-for-switch";
import { Link } from "@/i18n/navigation";
import { formatNumber } from "@/lib/format";
import { describePublicPage } from "@/lib/public-page";
import { readAmount, readCount, readQuery, without, type Query, type RawQuery } from "@/lib/query";
import { getUserId } from "@/lib/session";
import { liveCategories, searchWish } from "@/lib/stores/wish";

/** Stores are read while the page loads. */
export const maxDuration = 30;

const names = ["q", "category", "brand", "origin", "new", "min", "max", "sort"] as const;
type Props = { searchParams: Promise<RawQuery> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const [query, locale, t] = await Promise.all([searchParams.then((raw) => readQuery(raw, names)), getLocale(), getTranslations("discover")]);
  const { category: slug, ...rest } = query;
  const category = slug && (await getCategories(locale)).find((item) => item.slug === slug);
  // Search engines get Discover and its categories. Every other mix of filters is the same products again.
  if ((slug && !category) || Object.keys(rest).length > 0) return { title: t("title"), robots: { index: false } };
  const title = category ? category.name : t("title");
  const description = category ? t("aboutCategory", { category: category.name }) : t("about");
  return { title, ...describePublicPage({ locale, path: category ? `/discover?category=${category.slug}` : "/discover", title, description }) };
}

const sorts = ["newest", "price_asc", "price_desc"] as const;

export default async function DiscoverPage({ searchParams }: Props) {
  const raw = await searchParams;
  const query = readQuery(raw, names);
  const [locale, t, tFilters] = await Promise.all([getLocale(), getTranslations("discover"), getTranslations("filters")]);
  const [categories, brands] = await Promise.all([getCategories(locale), getDiscoverBrands(locale)]);

  const filters: Filter[] = [
    { kind: "select", name: "category", label: tFilters("category"), all: tFilters("allCategories"), options: categories.map((item) => ({ value: item.slug, label: item.name })) },
    { kind: "select", name: "brand", label: tFilters("brand"), all: tFilters("allBrands"), options: brands.map((item) => ({ value: item.slug, label: item.name })) },
    { kind: "amount", name: "min", label: tFilters("minPrice") },
    { kind: "amount", name: "max", label: tFilters("maxPrice") },
    { kind: "check", name: "origin", value: "EG", label: tFilters("egyptian") },
    { kind: "check", name: "new", value: "1", label: tFilters("newOnly") },
  ];
  const amount = (value: string | undefined) => formatNumber(readAmount(value) ?? 0, locale);
  const applied = [
    { name: "category", label: categories.find((item) => item.slug === query.category)?.name },
    { name: "brand", label: brands.find((item) => item.slug === query.brand)?.name },
    { name: "min", label: query.min && tFilters("from", { amount: amount(query.min) }) },
    { name: "max", label: query.max && tFilters("upTo", { amount: amount(query.max) }) },
    { name: "origin", label: query.origin && tFilters("egyptian") },
    { name: "new", label: query.new && tFilters("newOnly") },
  ].flatMap(({ name, label }) => (label ? [{ label, without: without(query, name) }] : []));
  const searching = Object.keys(query).length > 0;

  return (
    <div className="page">
      <PageHeader title={t("title")} />
      <FilterBar
        placeholder={t("placeholder")}
        query={query}
        filters={filters}
        applied={applied}
        sorts={[
          ...(query.q ? [{ value: "relevance", label: tFilters("relevance") }] : []),
          ...sorts.map((value) => ({ value, label: tFilters(value) })),
        ]}
      />
      {searching ? <Results query={query} raw={raw} brands={brands} locale={locale} /> : <Browse raw={raw} brands={brands} locale={locale} />}
    </div>
  );
}

type Section = { raw: RawQuery; brands: DiscoverBrand[]; locale: Locale };

async function Results({ query, raw, brands: all, locale }: Section & { query: Query }) {
  const t = await getTranslations("discover");
  const count = readCount(raw);
  const min = readAmount(query.min), max = readAmount(query.max);
  const [products, brands] = await Promise.all([
    searchProducts(
      locale,
      {
        p_query: query.q,
        p_category: query.category,
        p_brand: query.brand,
        p_origin: query.origin,
        p_new_only: query.new === "1",
        p_min_price: min,
        p_max_price: max,
        p_sort: query.sort,
      },
      count,
    ),
    query.q ? listBrands(locale, { p_query: query.q }, 3) : null,
  ]);
  const nothing = (
    <EmptyState title={query.q ? t("noMatchTitle", { query: `\u2068${query.q}\u2069` }) : t("noResultsTitle")} text={t("noResultsText")}>
      <ButtonLink href="/discover">{t("clear")}</ButtonLink>
    </EmptyState>
  );
  // Stores do not say when something came out, so they have no answer to "new arrivals".
  const wish = query.new ? null : searchWish({ query: query.q, category: query.category, min, max });
  const asked = all.filter((brand) => (!query.brand || brand.slug === query.brand) && (!query.origin || brand.isEgyptian));
  const known = products.items.length > 0 || Boolean(brands?.items.length);
  const live = wish && asked.some((brand) => brand.store) && (
    <Suspense key={JSON.stringify(query)} fallback={<LiveSkeleton />}>
      <LiveProducts
        brands={asked}
        wish={wish}
        search={query.q}
        isTyped={Boolean(query.q || query.min || query.max)}
        sort={query.sort}
        count={readCount(raw, shelfCount)}
        query={{ ...query, ...readQuery(raw, ["n"]) }}
        showSites={Boolean(query.brand)}
        empty={known ? null : nothing}
      />
    </Suspense>
  );
  if (!known) return live || nothing;
  return (
    <>
      {brands && brands.items.length > 0 && (
        <section className="mb-14">
          <SectionHeading
            title={t("brands")}
            href={brands.hasMore ? { pathname: "/discover/brands", query: { q: query.q! } } : undefined}
            action={t("allBrands")}
          />
          <BrandGrid brands={brands.items} />
        </section>
      )}
      {(products.items.length > 0 || !live) && (
        <section className="mb-16">
          <SectionHeading title={t("products")} />
          {products.items.length ? (
            <ProductGrid products={products.items} first={!brands?.items.length} />
          ) : (
            <p className="text-text-muted">{t("noProducts")}</p>
          )}
          <ShowMore query={{ ...query, ...readQuery(raw, [shelfCount]) }} shown={count} hasMore={products.hasMore} />
        </section>
      )}
      {live}
    </>
  );
}

async function Browse({ raw, brands, locale }: Section) {
  const [t, tStores] = await Promise.all([getTranslations("discover"), getTranslations("stores")]);
  const [categories, all, egyptian, latest, popular, popularBrands, shopFor, userId] = await Promise.all([
    getShopCategories(locale),
    getCategories(locale),
    listBrands(locale, { p_origin: "EG" }, 3),
    searchProducts(locale, { p_sort: "newest" }, 8),
    getPopularProducts(locale),
    getPopularBrands(locale),
    getShopFor(),
    getUserId(),
  ]);
  const hasStores = brands.some((brand) => brand.store);
  if (latest.items.length === 0 && brands.length === 0) {
    return (
      <EmptyState title={t("emptyTitle")} text={t("emptyText")}>
        <ButtonLink href="/add/brand">{t("addBrand")}</ButtonLink>
      </EmptyState>
    );
  }
  // Some brands are known before any of their products are filed under a category.
  const others = brands.length > 0 && egyptian.items.length === 0 && popularBrands.length === 0 ? await listBrands(locale, {}, 3) : null;
  return (
    <div className="space-y-20">
      {categories.length === 0 && hasStores && (
        <nav aria-label={t("categories")}>
          <ul className="flex flex-wrap gap-x-7 border-b border-line pb-2">
            {all.filter((category) => liveCategories.includes(category.slug)).map((category) => (
              <li key={category.id}>
                <Link href={{ pathname: "/discover", query: { category: category.slug } }} className="inline-flex min-h-11 items-center font-semibold text-brand hover:underline hover:underline-offset-4">
                  {category.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
      {categories.length > 0 && (
        <section>
          <SectionHeading title={t("categories")} />
          <ul className="grid grid-cols-2 gap-x-3 gap-y-6 sm:gap-x-5 md:grid-cols-4 lg:gap-x-6">
            {categories.map((category) => (
              <li key={category.id} className="group relative">
                <div className="aspect-square overflow-hidden rounded-sm bg-surface-muted">
                  <div className="size-full transition-transform duration-300 group-hover:scale-[1.02]"><ProductImage photo={category.cover} compact /></div>
                </div>
                <h3 className="mt-2.5 font-semibold leading-snug">
                  <Link href={{ pathname: "/discover", query: { category: category.slug } }} className="after:absolute after:inset-0 after:rounded-sm focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-4 focus-visible:after:outline-brand">
                    {category.name}
                  </Link>
                </h3>
              </li>
            ))}
          </ul>
        </section>
      )}
      {hasStores && (
        <Suspense key={shopFor} fallback={<LiveSkeleton />}>
          <LiveProducts
            brands={brands}
            wish={wishFor(shopFor)}
            count={raw[shelfCount] ? readCount(raw, shelfCount) : null}
            query={{}}
            showSites
            nothing={tStores(shopFor === "all" ? "nothing" : shopFor === "men" ? "nothingMen" : "nothingWomen")}
            action={userId ? <ShopForSwitch value={shopFor} /> : null}
            empty={null}
          />
        </Suspense>
      )}
      {others && others.items.length > 0 && (
        <section>
          <SectionHeading title={t("brands")} href="/discover/brands" action={t("allBrands")} />
          <BrandGrid brands={others.items} />
        </section>
      )}
      {egyptian.items.length > 0 && (
        <section>
          <SectionHeading title={t("egyptian")} href={{ pathname: "/discover/brands", query: { origin: "EG" } }} action={t("allEgyptian")} />
          <BrandGrid brands={egyptian.items} />
        </section>
      )}
      {popular.length > 0 && (
        <section>
          <SectionHeading title={t("popular")} />
          <ProductGrid products={popular} />
        </section>
      )}
      {popularBrands.length > 0 && (
        <section>
          <SectionHeading title={t("popularBrands")} href="/discover/brands" action={t("allBrands")} />
          <BrandGrid brands={popularBrands} />
        </section>
      )}
      {latest.items.length > 0 && (
        <section>
          <SectionHeading title={t("latest")} href={{ pathname: "/discover", query: { sort: "newest" } }} action={t("seeAll")} />
          <ProductGrid products={latest.items} />
        </section>
      )}
    </div>
  );
}
