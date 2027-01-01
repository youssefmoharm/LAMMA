import type { Locale } from "@lamma/core/locales";
import { ArrowUpRight } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { FilterTabs } from "@/components/filter-tabs";
import { ShowMore } from "@/components/show-more";
import { heroPhotos } from "@/features/products/hero-photos";
import { CoverList } from "@/features/products/spread-list";
import type { Query } from "@/lib/query";
import { getShelves, type ShopFor, type Store } from "./data";
import { HeroPhotos } from "@/features/brands/brand-hero";
import { StoreCard } from "./store-card";

/** The address keeps how many of these are shown under its own name, apart from any other list on the page. */
export const shelfCount = "s";

function Sites({ stores, text }: { stores: Store[]; text: string }) {
  if (!stores.length) return null;
  return (
    <div className="mt-10 border-t border-line pt-5">
      <p className="text-text-muted">{text}</p>
      <ul className="mt-1 flex flex-wrap gap-x-6">
        {stores.map((store) => (
          <li key={store.id}>
            <a href={store.websiteUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-0.5 font-semibold text-brand underline decoration-line decoration-2 underline-offset-[6px] hover:decoration-brand">
              <bdi>{store.name}</bdi>
              <ArrowUpRight className="size-4 rtl:-scale-x-100" aria-hidden="true" />
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Products read from these brands' own stores. Slow stores are waited for here, so wrap it in Suspense. */
export async function Shelves({ stores, shopFor, count, query = {} }: { stores: Store[]; shopFor: ShopFor; count: number; query?: Query }) {
  const [locale, t] = await Promise.all([getLocale() as Promise<Locale>, getTranslations("stores")]);
  const { items, hasMore, none, failed } = await getShelves(stores, shopFor, locale, count);
  const open = none.length + failed.length < stores.length;
  return (
    <>
      {items.length > 0 ? (
        <CoverList items={items} card={(item, size, eager) => <StoreCard item={item} size={size} eager={eager} />} />
      ) : open && <p className="border-t border-line py-8 text-text-muted">{t(shopFor === "all" ? "nothing" : shopFor === "men" ? "nothingMen" : "nothingWomen")}</p>}
      <ShowMore name={shelfCount} query={query} shown={count} hasMore={hasMore && items.length > 0} />
      <Sites stores={failed} text={t("failed")} />
      <Sites stores={none} text={t("none")} />
    </>
  );
}

/** Two of the store's photos for the top of its brand's page. Ask for the same shelves as the list below, and they are read once. */
export async function StorePhotos({ stores, shopFor, count }: { stores: Store[]; shopFor: ShopFor; count: number }) {
  const { items } = await getShelves(stores, shopFor, (await getLocale()) as Locale, count);
  return <HeroPhotos photos={heroPhotos(items)} />;
}

/** Narrows the list to one brand, and is how to reach more than a few of each. */
export async function StoreFilter({ stores, chosen }: { stores: Store[]; chosen: string | null }) {
  const t = await getTranslations("stores");
  if (stores.length < 2) return null;
  return (
    <FilterTabs
      label={t("filter")}
      tabs={[{ id: null, name: t("allBrands") }, ...stores].map(({ id, name }) => ({
        key: id ?? "all", label: name, href: { pathname: "/home", query: id ? { brand: id } : {} }, current: chosen === id,
      }))}
    />
  );
}
