import type { Locale } from "@lamma/core/locales";
import { ArrowUpRight } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { ShowMore } from "@/components/show-more";
import { grid } from "@/features/products/product-grid";
import { Link } from "@/i18n/navigation";
import type { Query } from "@/lib/query";
import { getShelves, wishFor, type ShopFor, type Store, type StoreItem } from "./data";
import { StoreCard } from "./store-card";

/** The address keeps how many of these are shown under its own name, apart from any other list on the page. */
export const shelfCount = "s";

export function StoreGrid({ items }: { items: StoreItem[] }) {
  return (
    <ul className={grid}>
      {items.map((item, index) => <li key={`${item.store.id} ${item.id}`} className="min-w-0"><StoreCard item={item} eager={index < 4} /></li>)}
    </ul>
  );
}

export function Sites({ stores, text }: { stores: Store[]; text: string }) {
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
  const { items, hasMore, none, failed } = await getShelves(stores, wishFor(shopFor), locale, count);
  const open = none.length + failed.length < stores.length;
  return (
    <>
      {items.length > 0 ? (
        <StoreGrid items={items} />
      ) : open && <p className="border-t border-line py-8 text-text-muted">{t(shopFor === "all" ? "nothing" : shopFor === "men" ? "nothingMen" : "nothingWomen")}</p>}
      <ShowMore name={shelfCount} query={query} shown={count} hasMore={hasMore && items.length > 0} />
      <Sites stores={failed} text={t("failed")} />
      <Sites stores={none} text={t("none")} />
    </>
  );
}

/** Narrows the list to one brand, and is how to reach more than a few of each. */
export async function StoreFilter({ stores, chosen }: { stores: Store[]; chosen: string | null }) {
  const t = await getTranslations("stores");
  if (stores.length < 2) return null;
  const choices = [{ id: null, name: t("allBrands") }, ...stores];
  return (
    <nav aria-label={t("filter")} className="mb-6 flex gap-x-6 overflow-x-auto border-b border-line">
      {choices.map(({ id, name }) => (
        <Link
          key={id ?? "all"}
          href={{ pathname: "/home", query: id ? { brand: id } : {} }}
          scroll={false}
          prefetch={false}
          aria-current={chosen === id ? "true" : undefined}
          className={`inline-flex min-h-11 shrink-0 items-center border-b-2 font-semibold ${chosen === id ? "border-brand text-brand" : "border-transparent text-text-muted hover:text-text"}`}
        >
          <bdi>{name}</bdi>
        </Link>
      ))}
    </nav>
  );
}
