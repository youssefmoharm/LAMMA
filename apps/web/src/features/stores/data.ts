import "server-only";
import type { Locale } from "@lamma/core/locales";
import { canonicalUrl } from "@lamma/core/urls";
import { catalogueHost, cataloguePage, type Found } from "@/lib/stores/cached";
import type { StoreProduct } from "@/lib/stores/catalogue";
import { everything, fold, forSide, type Wish } from "@/lib/stores/wish";
import { asViewer, call, getUserId } from "@/lib/session";

export type ShopFor = "men" | "women" | "all";
export const shopForOptions = ["men", "women", "all"] as const satisfies ShopFor[];

/** What this shopper chose, or else what their interests say. Everything, for a visitor. */
export const getShopFor = async (): Promise<ShopFor> => ((await getUserId()) ? ((await call("my_shop_for", {})) as ShopFor) : "all");

export type Store = { id: string; slug: string | null; name: string; /** In both languages, for searching. */ names: string; websiteUrl: string };

const toStore = (row: { id: string; slug: string | null; name: string; name_ar: string | null; website_url: string }, locale: Locale): Store => ({
  id: row.id,
  slug: row.slug,
  name: (locale === "ar" && row.name_ar) || row.name,
  names: [row.name, row.name_ar].filter(Boolean).join(" "),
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

export const getStoreHost = (store: Store): Promise<Found> => catalogueHost(store.websiteUrl);

export type StoreItem = StoreProduct & { store: Store; checkedAt: number; savedId: string | null };
type Shelf = { store: Store; state: "open" | "none" | "failed"; items: StoreItem[]; hasMore: boolean };

/** What to look for when only a side of the shop was chosen. */
export const wishFor = (shopFor: ShopFor): Wish => (shopFor === "all" ? everything : forSide(shopFor));

/** Enough of a store's products that fit. Stops early when the store is slow. */
async function readShelf(store: Store, wish: Wish, locale: Locale, wanted: number): Promise<Shelf> {
  const found = await getStoreHost(store);
  if (found === "failed") return { store, state: "failed", items: [], hasMore: false };
  if (!found.host) return { store, state: "none", items: [], hasMore: false };
  const items = new Map<string, StoreItem>();
  const deadline = Date.now() + 8_000;
  const ask = wish.ask(store.names);
  let cursor: string | null = null;
  for (let page = 0; page < wish.maxPages; page++) {
    const read: Awaited<ReturnType<typeof cataloguePage>> = await cataloguePage(found.host, ask, wish.language ?? locale, cursor);
    if (read === "failed") {
      if (items.size === 0) return { store, state: "failed", items: [], hasMore: false };
      break;
    }
    for (const product of read.products) {
      // A store's search is generous, so each answer is checked against what the store says about it.
      if (wish.fits(product, store.names)) items.set(product.id, { ...product, store, checkedAt: read.readAt, savedId: null });
    }
    cursor = read.next;
    if (!cursor || items.size >= wanted || Date.now() > deadline) break;
  }
  return { store, state: "open", items: [...items.values()], hasMore: cursor !== null };
}

/** Read together. More brands than this take turns through the brand filter. */
export const maxStores = 12;

export type Shelves = { items: StoreItem[]; hasMore: boolean; none: Store[]; failed: Store[] };

/** Products from these stores, one from each in turn, so that a big catalogue does not bury a small one. */
export async function getShelves(stores: Store[], wish: Wish, locale: Locale, count: number): Promise<Shelves> {
  const asked = stores.slice(0, maxStores);
  // Stores without a catalogue leave their share of the page to the others.
  const hosts = await Promise.all(asked.map(getStoreHost));
  const open = hosts.filter((found) => found !== "failed" && found.host).length;
  const shelves = await Promise.all(asked.map((store) => readShelf(store, wish, locale, Math.ceil(count / Math.max(open, 1)) + 1)));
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
}

// Discover

export type DiscoverBrand = { id: string; slug: string; name: string; isEgyptian: boolean; /** Null when LAMMA has no site for it. */ store: Store | null; hasProducts: boolean };

/** Every brand whose products this viewer may meet in Discover. */
export async function getDiscoverBrands(locale: Locale): Promise<DiscoverBrand[]> {
  return (await call("discover_brands", {})).map((row) => ({
    id: row.id,
    slug: row.slug,
    name: (locale === "ar" && row.name_ar) || row.name,
    isEgyptian: row.origin_country_code === "EG",
    store: row.website_url ? toStore({ ...row, website_url: row.website_url }, locale) : null,
    hasProducts: row.has_products,
  }));
}

/** A page asks a few stores at a time. Those named in the search go first, and the rest take turns by the hour. */
export function takeTurns(stores: Store[], query = ""): Store[] {
  const start = stores.length ? (Math.floor(Date.now() / 3_600_000) * maxStores) % stores.length : 0;
  const turns = [...stores.slice(start), ...stores.slice(0, start)];
  const words = fold(query).split(/\s+/).filter((word) => word.length > 2);
  const isNamed = (store: Store) => words.some((word) => fold(store.names).includes(word));
  return [...turns.filter(isNamed), ...turns.filter((store) => !isNamed(store))].slice(0, maxStores);
}

/** Leaves out what LAMMA already lists itself, which shows beside these. */
export async function withoutListed(items: StoreItem[]): Promise<StoreItem[]> {
  if (!items.length) return items;
  const link = (item: StoreItem) => canonicalUrl(new URL(item.url));
  const rows = await asViewer((db) =>
    db.selectFrom("products").select("canonical_url").where("status", "=", "published").where("canonical_url", "in", items.map(link)).execute(),
  );
  const listed = new Set(rows.map((row) => row.canonical_url));
  return items.filter((item) => !listed.has(link(item)));
}
