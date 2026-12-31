import "server-only";
import type { Locale } from "@lamma/core/locales";
import { canonicalUrl } from "@lamma/core/urls";
import { unstable_cache } from "next/cache";
import { cache } from "react";
import { findCatalogue, readCatalogue, type StoreProduct } from "@/lib/stores/catalogue";
import { FetchFailure } from "@/lib/links/safe-fetch";
import { asViewer, call, getUserId } from "@/lib/session";

export type ShopFor = "men" | "women" | "all";
export const shopForOptions = ["men", "women", "all"] as const satisfies ShopFor[];

/** What this shopper chose, or else what their interests say. Everything, for a visitor. */
export const getShopFor = async (): Promise<ShopFor> => ((await getUserId()) ? ((await call("my_shop_for", {})) as ShopFor) : "all");

export type Store = { id: string; slug: string | null; name: string; websiteUrl: string };

const toStore = (row: { id: string; slug: string | null; name: string; name_ar: string | null; website_url: string }, locale: Locale): Store => ({
  id: row.id,
  slug: row.slug,
  name: (locale === "ar" && row.name_ar) || row.name,
  websiteUrl: row.website_url,
});

/** Followed brands that have a site, including the ones still waiting for review. */
export async function getMyStores(locale: Locale): Promise<Store[]> {
  return (await call("my_brand_stores", {})).map((row) => toStore(row, locale));
}

/** A brand this shopper follows, or a published one. */
export async function getStore(locale: Locale, brandId: string): Promise<Store | null> {
  const followed = (await getMyStores(locale)).find((store) => store.id === brandId);
  if (followed) return followed;
  const row = await asViewer((db) =>
    db.selectFrom("brands").select(["id", "slug", "name", "name_ar", "website_url"]).where("id", "=", brandId).where("status", "=", "published").executeTakeFirst(),
  );
  return row?.website_url ? toStore({ ...row, website_url: row.website_url }, locale) : null;
}

// The time is part of each key, because the cache would otherwise hand out an
// expired answer once more while it fetches the next. A failure is remembered
// too, so that a store in trouble is left alone for a while.
const minutes = (length: number) => Math.floor(Date.now() / (length * 60_000));

type Found = { host: string | null } | "failed";
const failed = (what: string, site: string) => (error: unknown) => {
  if (!(error instanceof FetchFailure)) throw error;
  console.error(what, { site, reason: error.reason });
  return "failed" as const;
};
const cachedHost = (origin: string, length: number): Promise<Found> =>
  unstable_cache(
    async () => findCatalogue(new URL(origin)).then((host) => ({ host }), failed("Store not reached", origin)),
    ["store-host", origin, String(length), String(minutes(length))], { revalidate: length * 60 },
  )();
const cachedPage = (host: string, query: string, locale: Locale, cursor: string | null) =>
  unstable_cache(
    async () => readCatalogue(host, query, locale, cursor).then((page) => ({ ...page, readAt: Date.now() }), failed("Catalogue not read", host)),
    ["store-page", host, query, locale, cursor ?? "", String(minutes(10))], { revalidate: 600 },
  )();

export async function getStoreHost(store: Store): Promise<Found> {
  const origin = new URL(store.websiteUrl).origin.replace(/^http:/, "https:");
  const found = await cachedHost(origin, 60);
  // Down a moment ago is worth asking again sooner than "has no catalogue".
  return found === "failed" ? cachedHost(origin, 10) : found;
}

export type StoreItem = StoreProduct & { store: Store; checkedAt: number; savedId: string | null };
type Shelf = { store: Store; state: "open" | "none" | "failed"; items: StoreItem[]; hasMore: boolean };

/** Enough of a store's products for one side of the shop. Stops early when the store is slow. */
async function readShelf(store: Store, shopFor: ShopFor, locale: Locale, wanted: number): Promise<Shelf> {
  const found = await getStoreHost(store);
  if (found === "failed") return { store, state: "failed", items: [], hasMore: false };
  if (!found.host) return { store, state: "none", items: [], hasMore: false };
  const items = new Map<string, StoreItem>();
  const deadline = Date.now() + 8_000;
  let cursor: string | null = null;
  for (let page = 0; page < 12; page++) {
    const read: Awaited<ReturnType<typeof cachedPage>> = await cachedPage(found.host, shopFor === "all" ? "" : shopFor, locale, cursor);
    if (read === "failed") {
      if (items.size === 0) return { store, state: "failed", items: [], hasMore: false };
      break;
    }
    for (const product of read.products) {
      // Shown under men's or women's only when the store itself says so.
      if (shopFor === "all" || product.sides.includes(shopFor)) items.set(product.id, { ...product, store, checkedAt: read.readAt, savedId: null });
    }
    cursor = read.next;
    if (!cursor || items.size >= wanted || Date.now() > deadline) break;
  }
  return { store, state: "open", items: [...items.values()], hasMore: cursor !== null };
}

/** Read together. More brands than this take turns through the brand filter. */
const maxStores = 12;

export type Shelves = { items: StoreItem[]; hasMore: boolean; none: Store[]; failed: Store[] };

/** Products from these stores, one from each in turn, so that a big catalogue does not bury a small one. Read once per request for the same list of stores. */
export const getShelves = cache(async (stores: Store[], shopFor: ShopFor, locale: Locale, count: number): Promise<Shelves> => {
  const asked = stores.slice(0, maxStores);
  // Stores without a catalogue leave their share of the page to the others.
  const hosts = await Promise.all(asked.map(getStoreHost));
  const open = hosts.filter((found) => found !== "failed" && found.host).length;
  const shelves = await Promise.all(asked.map((store) => readShelf(store, shopFor, locale, Math.ceil(count / Math.max(open, 1)) + 1)));
  const mixed: StoreItem[] = [];
  for (let row = 0; shelves.some((shelf) => row < shelf.items.length); row++) {
    mixed.push(...shelves.flatMap((shelf) => shelf.items[row] ?? []));
  }
  const items = mixed.slice(0, count);
  const links = new Map(items.map((item) => [canonicalUrl(new URL(item.url)), item]));
  const marked = links.size > 0 && (await getUserId()) !== null;
  for (const { id, canonical_url: link } of marked ? await call("my_saved_links", { p_urls: [...links.keys()] }) : []) {
    const item = links.get(link);
    if (item) item.savedId = id;
  }
  return {
    items,
    hasMore: mixed.length > count || shelves.some((shelf) => shelf.hasMore),
    none: shelves.filter((shelf) => shelf.state === "none").map((shelf) => shelf.store),
    failed: shelves.filter((shelf) => shelf.state === "failed").map((shelf) => shelf.store),
  };
});
