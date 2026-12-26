import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { ButtonLink } from "@/components/button";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { SectionHeading } from "@/components/section-heading";
import { ShowMore } from "@/components/show-more";
import { BrandGrid } from "@/features/brands/brand-card";
import { countFollowedBrands, getHomeFeed, getInterestIds, getSuggestedBrands } from "@/features/catalogue";
import { CardsSkeleton, ProductGrid } from "@/features/products/product-grid";
import { getMyStores, getShopFor } from "@/features/stores/data";
import { shelfCount, Shelves, StoreFilter } from "@/features/stores/shelves";
import { ShopForSwitch } from "@/features/stores/shop-for-switch";
import { readCount, readQuery, type Query, type RawQuery } from "@/lib/query";
import { requireViewer } from "@/lib/viewer";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("home") };
}

/** Stores are read while the page loads. */
export const maxDuration = 30;

/** Products shown before the brand suggestions break up the feed. */
const opening = 9;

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
  const [feed, suggestions, interestIds, followed, stores, shopFor] = await Promise.all([
    getHomeFeed(locale, at, count),
    getSuggestedBrands(locale),
    getInterestIds(),
    countFollowedBrands(),
    getMyStores(locale),
    getShopFor(),
  ]);
  const chosen = stores.find((store) => store.id === query.brand) ?? null;
  const shown = chosen ? [chosen] : stores;
  // Each of the two lists keeps the other's length in the address, so that
  // opening more of one does not shorten the other.
  const shelfQuery: Query = chosen ? { brand: chosen.id } : {};
  const personal = followed > 0 || stores.length > 0 || interestIds.length > 0;

  return (
    <div className="page">
      <PageHeader
        title={viewer.displayName ? t("greeting", { name: `\u2068${viewer.displayName}\u2069` }) : t("greetingNoName")}
        intro={feed.items.length || stores.length ? t(personal ? "introPersonal" : "introNew") : undefined}
      >
        {feed.items.length > 0 && (
          <ButtonLink href="/settings/interests" variant="quiet">{t(interestIds.length ? "editInterests" : "pickInterests")}</ButtonLink>
        )}
      </PageHeader>
      {stores.length > 0 && (
        <section className="mb-16">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
            <h2 className="display text-title">{tStores("title")}</h2>
            <ShopForSwitch value={shopFor} />
          </div>
          <StoreFilter stores={stores} chosen={chosen?.id ?? null} />
          <Suspense key={`${shopFor} ${chosen?.id}`} fallback={<CardsSkeleton />}>
            <Shelves stores={shown} shopFor={shopFor} count={readCount(raw, shelfCount)} query={{ at, ...shelfQuery, ...readQuery(raw, ["n"]) }} />
          </Suspense>
        </section>
      )}
      {feed.items.length ? (
        <ProductGrid products={feed.items.slice(0, opening)} lead first={stores.length === 0} />
      ) : stores.length === 0 && (
        <EmptyState title={t("emptyTitle")} text={t("emptyText")}>
          <ButtonLink href="/settings/interests">{t(interestIds.length ? "editInterests" : "pickInterests")}</ButtonLink>
        </EmptyState>
      )}
      {suggestions.length > 0 && (
        <section className="my-16 border-y border-line py-10">
          <SectionHeading title={t(personal ? "suggestions" : "suggestionsNew")} href="/discover/brands" action={t("allBrands")} />
          <BrandGrid brands={suggestions} />
        </section>
      )}
      {feed.items.length > opening && (
        <>
          {suggestions.length === 0 && <div className="h-10" />}
          <h2 className="sr-only">{t("more")}</h2>
          <ProductGrid products={feed.items.slice(opening)} />
        </>
      )}
      <ShowMore query={{ at, ...shelfQuery, ...readQuery(raw, [shelfCount]) }} shown={count} hasMore={feed.hasMore} />
    </div>
  );
}
