import type { Locale } from "@lamma/core/locales";
import { getLocale, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { ShowMore } from "@/components/show-more";
import { CardsSkeleton } from "@/features/products/product-grid";
import { getShelves, takeTurns, withoutListed, type DiscoverBrand, type StoreItem } from "@/features/stores/data";
import { maySearchStores } from "@/features/stores/limits";
import { shelfCount, Sites, StoreGrid } from "@/features/stores/shelves";
import type { Query } from "@/lib/query";
import { getUserId } from "@/lib/session";
import type { Wish } from "@/lib/stores/wish";

/** Shown before anybody asks for more, two rows on a wide screen. */
const opening = 8;

const byPrice = (direction: 1 | -1) => (a: StoreItem, b: StoreItem) =>
  a.price && b.price ? direction * (a.price.amount - b.price.amount) : Number(!a.price) - Number(!b.price);

type Props = {
  brands: DiscoverBrand[];
  wish: Wish;
  /** What was typed, to ask the brands it names first. */
  search?: string;
  /** Made of a shopper's own words or amounts, so that it is limited. */
  isTyped?: boolean;
  sort?: string;
  /** Null for the opening rows only. */
  count: number | null;
  query: Query;
  /** Names the brands that could not be shown here, with a link to each. */
  showSites?: boolean;
  /** Changes what is shown, so it stays when nothing is. `nothing` says so. */
  action?: ReactNode;
  nothing?: string;
  /** Instead of the whole section, when there is nothing to show. */
  empty: ReactNode;
};

async function Heading({ action }: { action?: ReactNode }) {
  const t = await getTranslations("discover");
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div>
        <h2 className="display text-title">{t("live")}</h2>
        <p className="mt-1 text-text-muted">{t("liveIntro")}</p>
      </div>
      {action}
    </div>
  );
}

export function LiveSkeleton() {
  return <section><Heading /><CardsSkeleton /></section>;
}

/** What the brands' own stores have now. Slow stores are waited for here, so wrap it in Suspense. */
export async function LiveProducts({ brands, wish, search, isTyped = false, sort, count, query, showSites = false, action, nothing, empty }: Props) {
  const [locale, t, tStores] = await Promise.all([getLocale() as Promise<Locale>, getTranslations("discover"), getTranslations("stores")]);
  if (isTyped && !(await maySearchStores(await getUserId()))) return empty;
  const stores = takeTurns(brands.flatMap((brand) => brand.store ?? []), search);
  const shelves = await getShelves(stores, wish, locale, count ?? opening);
  const items = await withoutListed(shelves.items);
  const direction = sort === "price_asc" ? 1 : sort === "price_desc" ? -1 : null;
  if (direction) items.sort(byPrice(direction));
  // A brand with products on LAMMA itself is not missing, whatever its site offers.
  const listed = new Set(brands.filter((brand) => brand.hasProducts).map((brand) => brand.id));
  const missing = (list: typeof stores) => (showSites ? list.filter((store) => !listed.has(store.id)) : []);
  const none = missing(shelves.none), failed = missing(shelves.failed);
  const answered = shelves.none.length + shelves.failed.length < stores.length;
  const choice = answered ? action : null;
  if (items.length + none.length + failed.length === 0 && !choice) return empty;
  return (
    <section>
      {(items.length > 0 || choice) && <Heading action={choice} />}
      {items.length > 0 ? (
        <>
          {direction && <p className="-mt-3 mb-5 text-sm text-text-muted">{t("liveSorted")}</p>}
          <StoreGrid items={items} />
        </>
      ) : choice && <p className="border-t border-line py-8 text-text-muted">{nothing}</p>}
      <ShowMore name={shelfCount} query={query} shown={count ?? 0} hasMore={shelves.hasMore && items.length > 0} />
      <Sites stores={failed} text={tStores("failed")} />
      <Sites stores={none} text={tStores("none")} />
    </section>
  );
}
