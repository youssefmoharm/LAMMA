import "server-only";
import type { Locale } from "@lamma/core/locales";
import type { Database } from "@lamma/core/database";
import { siteDomain } from "@lamma/core/urls";
import { env } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

type Tables = Database["public"]["Tables"];
type Functions = Database["public"]["Functions"];
type ProductRow = Database["public"]["CompositeTypes"]["product_card"];
type BrandRow = Database["public"]["CompositeTypes"]["brand_card"];

export type Category = { id: string; slug: string; name: string };
export type Price = {
  amount: number;
  original: number | null;
  currency: string;
  checkedAt: string;
  /** Entered with a shopper's own link, and seen only by them. */
  personal: boolean;
  /** Checked too long ago to present as today's price. */
  stale: boolean;
};
export type Availability = Database["public"]["Enums"]["availability"];
export type ProductSummary = {
  id: string;
  title: string;
  photo: string | null;
  price: Price | null;
  availability: Availability;
  isNew: boolean;
  /** No slug when it is only a name a shopper typed. */
  brand: { slug: string | null; name: string } | null;
  merchant: string;
  isListed: boolean;
  isSaved: boolean;
};
export type BrandSummary = {
  id: string;
  slug: string;
  name: string;
  logoUrl: string | null;
  isEgyptian: boolean;
  isVerified: boolean;
  productCount: number;
  covers: string[];
  isFollowed: boolean;
};
export type Page<T> = { items: T[]; hasMore: boolean };

const staleAfterDays = 14;

export function unwrap<T>(result: { data: T | null; error: { message: string } | null }, what: string): T {
  if (result.error || result.data === null) {
    throw new Error(`Could not load ${what}`, { cause: result.error });
  }
  return result.data;
}

const localName = (row: { name: string | null; name_ar: string | null }, locale: Locale): string =>
  (locale === "ar" && row.name_ar) || (row.name ?? "");

const toCategory = (row: { id: string; slug: string; name_en: string; name_ar: string }, locale: Locale): Category => ({
  id: row.id,
  slug: row.slug,
  name: locale === "ar" ? row.name_ar : row.name_en,
});

const storeName = (url: string): string => siteDomain(new URL(url));

export const brandLogoUrl = (path: string | null): string | null =>
  path && `${env.supabaseUrl}/storage/v1/object/public/brand-logos/${path}`;

export function toPrice(row: Pick<ProductRow, "price" | "original_price" | "currency_code" | "last_verified_at">, personal = false): Price | null {
  if (row.price === null || !row.currency_code || !row.last_verified_at) return null;
  return {
    amount: row.price,
    original: row.original_price,
    currency: row.currency_code,
    checkedAt: row.last_verified_at,
    personal,
    stale: Date.now() - Date.parse(row.last_verified_at) > staleAfterDays * 86_400_000,
  };
}

const toProduct = (row: ProductRow, locale: Locale): ProductSummary => ({
  id: row.id!,
  title: row.title ?? "",
  photo: row.photo,
  price: toPrice(row, row.is_personal ?? false),
  availability: row.availability ?? "unknown",
  isNew: row.is_new ?? false,
  brand: row.brand_name ? { slug: row.brand_slug, name: localName({ name: row.brand_name, name_ar: row.brand_name_ar }, locale) } : null,
  merchant: row.merchant_name ?? "",
  isListed: row.is_listed ?? true,
  isSaved: row.is_saved ?? false,
});

const toBrand = (row: BrandRow, locale: Locale): BrandSummary => ({
  id: row.id!,
  slug: row.slug!,
  name: localName(row, locale),
  logoUrl: brandLogoUrl(row.logo_path),
  isEgyptian: row.origin_country_code === "EG",
  isVerified: row.verification === "verified",
  productCount: row.product_count ?? 0,
  covers: row.covers ?? [],
  isFollowed: row.is_followed ?? false,
});

/** Lists ask for one item more than they show, to know whether there is more. */
function toPage<Row, Item>(rows: Row[], count: number, map: (row: Row) => Item): Page<Item> {
  return { items: rows.slice(0, count).map(map), hasMore: rows.length > count };
}

// Categories and interests

export async function getCategories(locale: Locale, interestsOnly = false): Promise<Category[]> {
  const supabase = await createClient();
  let query = supabase.from("product_categories").select("id, slug, name_en, name_ar").order("sort_order").order("slug");
  if (interestsOnly) query = query.eq("is_interest", true);
  const rows = unwrap(await query, "categories");
  return rows.map((row) => toCategory(row, locale));
}

export async function getInterestIds(): Promise<string[]> {
  const supabase = await createClient();
  const rows = unwrap(await supabase.from("user_interests").select("category_id"), "interests");
  return rows.map((row) => row.category_id);
}

export async function getShopCategories(locale: Locale): Promise<(Category & { cover: string | null })[]> {
  const supabase = await createClient();
  const rows = unwrap(await supabase.rpc("shop_categories"), "categories");
  return rows.map((row) => ({ ...toCategory(row, locale), cover: row.cover }));
}

// Products

export async function getHomeFeed(locale: Locale, at: string, count: number): Promise<Page<ProductSummary>> {
  const supabase = await createClient();
  const rows = unwrap(await supabase.rpc("home_feed", { p_at: at, p_limit: count + 1 }), "the feed");
  return toPage(rows, count, (row) => toProduct(row, locale));
}

export type ProductSearch = Omit<Functions["search_products"]["Args"], "p_limit">;

export async function searchProducts(locale: Locale, search: ProductSearch, count: number): Promise<Page<ProductSummary>> {
  const supabase = await createClient();
  const rows = unwrap(await supabase.rpc("search_products", { ...search, p_limit: count + 1 }), "products");
  return toPage(rows, count, (row) => toProduct(row, locale));
}

export async function getPopularProducts(locale: Locale, limit = 8): Promise<ProductSummary[]> {
  const supabase = await createClient();
  const rows = unwrap(await supabase.rpc("popular_products", { p_limit: limit }), "popular products");
  return rows.map((row) => toProduct(row, locale));
}

export type ProductDetails = Omit<ProductSummary, "photo"> & {
  photos: string[];
  description: string | null;
  url: string;
  store: string;
  categories: Category[];
  isPublished: boolean;
  /** Set when the details are this shopper's own: where to correct them. */
  submissionId: string | null;
};

export async function getProduct(locale: Locale, id: string): Promise<ProductDetails | null> {
  const supabase = await createClient();
  // Row-level security decides whether this shopper may see the product.
  const [product, saved] = await Promise.all([
    supabase
      .from("products")
      .select(
        `id, title, description, product_url, price, original_price, currency_code, availability, last_verified_at,
         released_at, status, merchants!inner(name), brands(slug, name, name_ar, status),
         product_images(id, position), product_category_links(product_categories!inner(id, slug, name_en, name_ar))`,
      )
      .eq("id", id)
      .order("position", { referencedTable: "product_images" })
      .maybeSingle(),
    supabase
      .from("saved_products")
      .select(
        `custom_url, custom_title, custom_description, custom_image_url, custom_price, custom_currency_code, custom_price_at,
         custom_brand_name, brands(slug, name, name_ar, status), product_categories(id, slug, name_en, name_ar)`,
      )
      .eq("product_id", id)
      .maybeSingle(),
  ]);
  if (product.error || saved.error) throw new Error("Could not load the product", { cause: product.error ?? saved.error });
  const row = product.data;
  if (!row) return null;
  const own = saved.data;
  if (row.status !== "published" && own?.custom_title) {
    const { data: submission } = await supabase
      .from("url_submissions")
      .select("id")
      .eq("product_id", id)
      .not("details", "is", null)
      .order("details_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const url = own.custom_url ?? row.product_url;
    const known = own.brands?.status === "published" ? own.brands : null;
    return {
      id: row.id,
      title: own.custom_title,
      photos: own.custom_image_url ? [`saved-${row.id}`] : [],
      description: own.custom_description,
      price: toPrice(
        { price: own.custom_price, original_price: null, currency_code: own.custom_currency_code, last_verified_at: own.custom_price_at },
        true,
      ),
      availability: "unknown",
      isNew: false,
      brand: known ? { slug: known.slug, name: localName(known, locale) } : own.custom_brand_name ? { slug: null, name: own.custom_brand_name } : null,
      merchant: row.merchants.name,
      isListed: true,
      isSaved: true,
      isPublished: false,
      submissionId: submission?.id ?? null,
      url,
      store: storeName(url),
      categories: own.product_categories ? [toCategory(own.product_categories, locale)] : [],
    };
  }
  // Nobody has described it yet, so there is nothing to show.
  if (!row.title) return null;
  const released = row.released_at ? Date.now() - Date.parse(row.released_at) : -1;
  return {
    id: row.id,
    title: row.title,
    photos: row.product_images.map((image) => image.id),
    description: row.description,
    price: toPrice(row),
    availability: row.availability,
    isNew: released >= 0 && released <= 30 * 86_400_000,
    brand: row.brands?.status === "published" ? { slug: row.brands.slug, name: localName(row.brands, locale) } : null,
    merchant: row.merchants.name,
    isListed: row.status === "published" || row.status === "pending",
    isSaved: saved.data !== null,
    url: row.product_url,
    isPublished: row.status === "published",
    submissionId: null,
    store: storeName(row.product_url),
    categories: row.product_category_links.map(({ product_categories: category }) => toCategory(category, locale)),
  };
}

// Brands

export type BrandSearch = Omit<Functions["list_brands"]["Args"], "p_limit">;

export async function listBrands(locale: Locale, search: BrandSearch, count: number): Promise<Page<BrandSummary>> {
  const supabase = await createClient();
  const rows = unwrap(await supabase.rpc("list_brands", { ...search, p_limit: count + 1 }), "brands");
  return toPage(rows, count, (row) => toBrand(row, locale));
}

export async function getMyBrands(locale: Locale, count: number): Promise<Page<BrandSummary>> {
  const supabase = await createClient();
  const rows = unwrap(await supabase.rpc("my_brands", { p_limit: count + 1 }), "followed brands");
  return toPage(rows, count, (row) => toBrand(row, locale));
}

export async function countFollowedBrands(): Promise<number> {
  const supabase = await createClient();
  const { count, error } = await supabase
    .from("user_followed_brands")
    .select("brand_id, brands!inner(status)", { count: "exact", head: true })
    .eq("brands.status", "published");
  if (error) throw new Error("Could not count followed brands", { cause: error });
  return count ?? 0;
}

/** Brands this shopper sent that staff have not looked at yet. */
export async function getPendingBrands(): Promise<{ id: string; name: string; domain: string }[]> {
  const supabase = await createClient();
  return unwrap(await supabase.rpc("my_pending_brands"), "brands under review");
}

export async function getSuggestedBrands(locale: Locale, limit = 3): Promise<BrandSummary[]> {
  const supabase = await createClient();
  const rows = unwrap(await supabase.rpc("suggested_brands", { p_limit: limit }), "suggested brands");
  return rows.map((row) => toBrand(row, locale));
}

export async function getPopularBrands(locale: Locale, limit = 3): Promise<BrandSummary[]> {
  const supabase = await createClient();
  const rows = unwrap(await supabase.rpc("popular_brands", { p_limit: limit }), "popular brands");
  return rows.map((row) => toBrand(row, locale));
}

export type BrandDetails = Omit<BrandSummary, "covers" | "productCount"> & {
  description: { text: string; lang: Locale } | null;
  websiteUrl: string | null;
  categories: Category[];
};

const brandColumns =
  "id, slug, name, name_ar, description_en, description_ar, website_url, logo_path, origin_country_code, verification" as const;

export async function getBrand(locale: Locale, slug: string): Promise<BrandDetails | null> {
  const supabase = await createClient();
  const { data: row, error } = await supabase
    .from("brands")
    .select(`${brandColumns}, brand_categories(product_categories!inner(id, slug, name_en, name_ar))`)
    .eq("slug", slug)
    .eq("status", "published" satisfies Tables["brands"]["Row"]["status"])
    .maybeSingle();
  if (error) throw new Error("Could not load the brand", { cause: error });
  if (!row) return null;
  const follow = await supabase.from("user_followed_brands").select("brand_id").eq("brand_id", row.id).maybeSingle();
  if (follow.error) throw new Error("Could not load the brand", { cause: follow.error });
  // Show the other language rather than nothing, marked as such.
  const other: Locale = locale === "ar" ? "en" : "ar";
  const texts: Record<Locale, string | null> = { ar: row.description_ar, en: row.description_en };
  const lang = texts[locale] ? locale : other;
  return {
    id: row.id,
    slug: row.slug,
    name: localName(row, locale),
    logoUrl: brandLogoUrl(row.logo_path),
    isEgyptian: row.origin_country_code === "EG",
    isVerified: row.verification === "verified",
    isFollowed: follow.data !== null,
    description: texts[lang] ? { text: texts[lang], lang } : null,
    websiteUrl: row.website_url,
    categories: row.brand_categories.map(({ product_categories: category }) => toCategory(category, locale)),
  };
}

// Saved products and collections

export async function getSaved(
  locale: Locale,
  search: Omit<Functions["my_saved"]["Args"], "p_limit">,
  count: number,
): Promise<Page<ProductSummary>> {
  const supabase = await createClient();
  const rows = unwrap(await supabase.rpc("my_saved", { ...search, p_limit: count + 1 }), "saved products");
  return toPage(rows, count, (row) => toProduct(row, locale));
}

export type Option = { value: string; label: string };

export async function getSavedFilters(locale: Locale): Promise<{ brands: Option[]; categories: Option[] }> {
  const supabase = await createClient();
  const rows = unwrap(await supabase.rpc("my_saved_facets"), "saved filters");
  const pick = (kind: string) =>
    rows.filter((row) => row.kind === kind).map((row) => ({ value: row.id, label: localName(row, locale) }));
  return { brands: pick("brand"), categories: pick("category") };
}

export type Collection = { id: string; name: string; count: number; covers: string[] };

export async function getCollections(id?: string): Promise<Collection[]> {
  const supabase = await createClient();
  const rows = unwrap(await supabase.rpc("my_collections", id ? { p_id: id } : {}), "collections");
  return rows.map((row) => ({ id: row.id, name: row.name, count: row.item_count, covers: row.covers }));
}
