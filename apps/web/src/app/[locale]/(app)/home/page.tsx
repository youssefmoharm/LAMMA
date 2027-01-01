import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense, type ComponentProps } from "react";
import { ButtonLink } from "@/components/button";
import { EmptyState } from "@/components/empty-state";
import { SectionHeading } from "@/components/section-heading";
import { ShowMore } from "@/components/show-more";
import { BrandFeature } from "@/features/brands/brand-feature";
import { countFollowedBrands, getHomeFeed, getInterestIds, getShopCategories, getSuggestedBrands, type ProductSummary } from "@/features/catalogue";
import { CategoryIndex } from "@/features/products/category-index";
import { ProductCard } from "@/features/products/product-card";
import { CoverSkeleton } from "@/features/products/product-grid";
import { CoverList, SpreadList } from "@/features/products/spread-list";
import { getMyStores, getShopFor } from "@/features/stores/data";
import { shelfCount, Shelves, StoreFilter } from "@/features/stores/shelves";
import { ShopForSwitch } from "@/features/stores/shop-for-switch";
import { formatToday } from "@/lib/format";
import { readCount, readQuery, type Query, type RawQuery } from "@/lib/query";
import { requireViewer } from "@/lib/viewer";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("home") };
}

/** Stores are read while the page loads. */
export const maxDuration = 30;

/** Products shown before a brand breaks up the feed: whole spreads, with a cover before them when nothing else has one. */
const opening = { withCover: 12, plain: 9 };

const card: ComponentProps<typeof SpreadList<ProductSummary>>["card"] = (product, size, eager) => <ProductCard product={product} size={size} eager={eager} />;

/** The moment this feed was first opened. Later pages reuse it, so the order holds still. */
function feedTime(value: string | undefined): string {
  const now = Date.now();
  const asked = value ? Date.parse(value) : NaN;
  return new Date(asked <= now && asked > now - 86_400_000 ? asked : now).toISOString();
}

export default async function HomePage({ searchParams }: { searchParams: Promise<RawQuery> }) {
  const raw = await searchParams;
  const count = readCount(raw);
  const query = readQuery(raw, ["at", "brand"]);
  const at = feedTime(query.at);
  const [viewer, locale, t, tStores] = await Promise.all([requireViewer(), getLocale(), getTranslations("home"), getTranslations("stores")]);
  const [feed, suggestions, interestIds, followed, stores, shopFor, categories] = await Promise.all([
    getHomeFeed(locale, at, count),
    getSuggestedBrands(locale),
    getInterestIds(),
    countFollowedBrands(),
    getMyStores(locale),
    getShopFor(),
    getShopCategories(locale),
  ]);
  const chosen = stores.find((store) => store.id === query.brand) ?? null;
  const shown = chosen ? [chosen] : stores;
  // Each of the two lists keeps the other's length in the address, so that
  // opening more of one does not shorten the other.
  const shelfQuery: Query = chosen ? { brand: chosen.id } : {};
  const personal = followed > 0 || stores.length > 0 || interestIds.length > 0;

  const split = stores.length ? opening.plain : opening.withCover;
  const [first, more] = [feed.items.slice(0, split), feed.items.slice(split)];

  return (
    <>
      <div className="page">
        <header className="pt-8 sm:pt-12">
          <h1 className="display text-display [overflow-wrap:anywhere]">
            {viewer.displayName ? t("greeting", { name: `\u2068${viewer.displayName}\u2069` }) : t("greetingNoName")}
          </h1>
          {!personal && feed.items.length > 0 && <p className="mt-3 max-w-xl text-lg text-text-muted">{t("introNew")}</p>}
          <div className="mt-5 mb-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-y border-line py-3 sm:mt-8 sm:mb-8">
            <p className="font-semibold">{formatToday(locale)}</p>
            {(stores.length > 0 || feed.items.length > 0) && <ShopForSwitch value={shopFor} />}
          </div>
        </header>
        {stores.length > 0 && (
          <section className="mb-20">
            <h2 className="mb-3 text-lg font-semibold">{tStores("title")}</h2>
            <StoreFilter stores={stores} chosen={chosen?.id ?? null} />
            <Suspense key={`${shopFor} ${chosen?.id}`} fallback={<CoverSkeleton />}>
              <Shelves stores={shown} shopFor={shopFor} count={readCount(raw, shelfCount)} query={{ at, ...shelfQuery, ...readQuery(raw, ["n"]) }} />
            </Suspense>
          </section>
        )}
        {first.length > 0 ? stores.length > 0 ? (
          <section>
            <SectionHeading title={t("picked")} />
            <SpreadList items={first} card={card} start="afterCover" />
          </section>
        ) : (
          <CoverList items={first} card={card} />
        ) : stores.length === 0 && (
          <EmptyState title={t("emptyTitle")} text={t("emptyText")}>
            <ButtonLink href="/settings/interests">{t(interestIds.length ? "editInterests" : "pickInterests")}</ButtonLink>
          </EmptyState>
        )}
      </div>
      {suggestions.length > 0 && (
        <div className="mt-16 lg:mt-20"><BrandFeature title={t(personal ? "suggestions" : "suggestionsNew")} brands={suggestions} /></div>
      )}
      <div className="page">
        {categories.length > 0 && (
          <section className="mt-16 lg:mt-20">
            <SectionHeading title={t("sections")} href="/settings/interests" action={t(interestIds.length ? "editInterests" : "pickInterests")} />
            <CategoryIndex categories={categories} />
          </section>
        )}
        {more.length > 0 && (
          <section className="mt-16 lg:mt-20">
            <SectionHeading title={t("more")} />
            <SpreadList items={more} card={card} start="middle" />
          </section>
        )}
        <ShowMore query={{ at, ...shelfQuery, ...readQuery(raw, [shelfCount]) }} shown={count} hasMore={feed.hasMore} />
      </div>
    </>
  );
}
