import "server-only";
import type { Locale } from "@lamma/core/locales";
import { siteDomain } from "@lamma/core/urls";
import type { Availability, BrandCard, Functions, ProductCard } from "@lamma/database/types";
import { sql } from "kysely";
import { jsonArrayFrom } from "kysely/helpers/postgres";
import { runAs, type Db } from "@/lib/database";
import { productPath } from "@/lib/paths";
import { asViewer, call, getUserId } from "@/lib/session";

export type Category = { id: string; slug: string; name: string };
export type Price = {
  amount: number;
  original: number | null;
  currency: string;
  checkedAt: Date;
  /** Entered with a shopper's own link, and seen only by them. */
  personal: boolean;
  /** Checked too long ago to present as today's price. */
  stale: boolean;
};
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
  /** Described by this shopper, for themselves alone. */
  isPersonal: boolean;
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

export const localName = (row: { name: string | null; name_ar: string | null }, locale: Locale): string =>
  (locale === "ar" && row.name_ar) || (row.name ?? "");

const toCategory = (row: { id: string; slug: string; name_en: string; name_ar: string }, locale: Locale): Category => ({
  id: row.id,
  slug: row.slug,
  name: locale === "ar" ? row.name_ar : row.name_en,
});

const storeName = (url: string): string => siteDomain(new URL(url));
/** Where this site serves a stored picture. See app/photo/[key]. */
const photoUrl = (key: string | null): string | null => key && `/photo/${key}`;

export function toPrice(row: Pick<ProductCard, "price" | "original_price" | "currency_code" | "last_verified_at">, personal = false): Price | null {
  if (row.price === null || !row.currency_code || !row.last_verified_at) return null;
  return {
    amount: row.price,
    original: row.original_price,
    currency: row.currency_code,
    checkedAt: row.last_verified_at,
    personal,
    stale: Date.now() - row.last_verified_at.getTime() > staleAfterDays * 86_400_000,
  };
}

export const toProduct = (row: ProductCard, locale: Locale): ProductSummary => ({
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
  isPersonal: row.is_personal ?? false,
});

const toBrand = (row: BrandCard, locale: Locale): BrandSummary => ({
  id: row.id!,
  slug: row.slug!,
  name: localName(row, locale),
  logoUrl: photoUrl(row.logo),
  isEgyptian: row.origin_country_code === "EG",
  isVerified: row.verification === "verified",
  productCount: row.product_count ?? 0,
  covers: row.covers ?? [],
  isFollowed: row.is_followed ?? false,
});

/** Lists ask for one item more than they show, to know whether there is more. */
export function toPage<Row, Item>(rows: Row[], count: number, map: (row: Row) => Item): Page<Item> {
  return { items: rows.slice(0, count).map(map), hasMore: rows.length > count };
}

// Categories and interests

const categoryColumns = ["id", "slug", "name_en", "name_ar"] as const;

export async function getCategories(locale: Locale, interestsOnly = false): Promise<Category[]> {
  const rows = await asViewer((db) =>
    db
      .selectFrom("product_categories")
      .select(categoryColumns)
      .$if(interestsOnly, (query) => query.where("is_interest", "=", true))
      .orderBy("sort_order")
      .orderBy("slug")
      .execute(),
  );
  return rows.map((row) => toCategory(row, locale));
}

export async function getInterestIds(): Promise<string[]> {
  const rows = await asViewer((db) => db.selectFrom("user_interests").select("category_id").execute());
  return rows.map((row) => row.category_id);
}

export async function getShopCategories(locale: Locale): Promise<(Category & { cover: string | null })[]> {
  const rows = await call("shop_categories", {});
  return rows.map((row) => ({ ...toCategory(row, locale), cover: row.cover }));
}

// Products

export async function getHomeFeed(locale: Locale, at: string, count: number): Promise<Page<ProductSummary>> {
  const rows = await call("home_feed", { p_at: new Date(at), p_limit: count + 1 });
  return toPage(rows, count, (row) => toProduct(row, locale));
}

export type ProductSearch = Omit<Functions["search_products"]["args"], "p_limit">;

export async function searchProducts(locale: Locale, search: ProductSearch, count: number): Promise<Page<ProductSummary>> {
  const rows = await call("search_products", { ...search, p_limit: count + 1 });
  return toPage(rows, count, (row) => toProduct(row, locale));
}

export async function getPopularProducts(locale: Locale, limit = 8): Promise<ProductSummary[]> {
  const rows = await call("popular_products", { p_limit: limit });
  return rows.map((row) => toProduct(row, locale));
}

export type ProductDetails = Omit<ProductSummary, "photo"> & {
  photos: string[];
  description: string | null;
  url: string;
  store: string;
  categories: Category[];
  isPublished: boolean;
  /** Opens for people without an account too. */
  isPublic: boolean;
  /** Set when the details are this shopper's own: where to correct them. */
  submissionId: string | null;
};

const readProduct = (db: Db, id: string) =>
  db
    .selectFrom("products as product")
    .innerJoin("merchants as merchant", "merchant.id", "product.merchant_id")
    // Staff can read brands that shoppers cannot. The product page names published ones only.
    .leftJoin("brands as brand", (join) => join.onRef("brand.id", "=", "product.brand_id").on("brand.status", "=", "published"))
    .select((eb) => [
      "product.id", "product.title", "product.description", "product.product_url", "product.price", "product.original_price",
      "product.currency_code", "product.availability", "product.last_verified_at", "product.released_at", "product.status",
      "product.brand_id", "brand.listing as brand_listing",
      "merchant.name as merchant", "brand.slug as brand_slug", "brand.name as brand_name", "brand.name_ar as brand_name_ar",
      jsonArrayFrom(
        eb.selectFrom("product_images as image").select("image.id").whereRef("image.product_id", "=", "product.id").orderBy("image.position"),
      ).as("images"),
      jsonArrayFrom(
        eb
          .selectFrom("product_category_links as link")
          .innerJoin("product_categories as category", "category.id", "link.category_id")
          .select(["category.id", "category.slug", "category.name_en", "category.name_ar"])
          .whereRef("link.product_id", "=", "product.id")
          .orderBy("category.sort_order"),
      ).as("categories"),
    ])
    .where("product.id", "=", id)
    .executeTakeFirst();

/** What this shopper noted down when they saved it. */
const readSaved = (db: Db, id: string) =>
  db
    .selectFrom("saved_products as saved")
    .leftJoin("brands as brand", (join) => join.onRef("brand.id", "=", "saved.custom_brand_id").on("brand.status", "=", "published"))
    .leftJoin("product_categories as category", "category.id", "saved.custom_category_id")
    .select((eb) => [
      "saved.custom_url", "saved.custom_title", "saved.custom_description", "saved.custom_image_url", "saved.custom_price",
      "saved.custom_currency_code", "saved.custom_price_at", "saved.custom_brand_name",
      "brand.slug as brand_slug", "brand.name as brand_name", "brand.name_ar as brand_name_ar",
      "category.id as category_id", "category.slug as category_slug", "category.name_en as category_name_en", "category.name_ar as category_name_ar",
      eb
        .selectFrom("url_submissions as submission")
        .select("submission.id")
        .whereRef("submission.product_id", "=", "saved.product_id")
        .where("submission.details", "is not", null)
        .orderBy("submission.details_at", "desc")
        .limit(1)
        .as("submission_id"),
    ])
    .where("saved.product_id", "=", id)
    .executeTakeFirst();

/** A brand that LAMMA lists, from a query that joined one. */
const toListedBrand = (row: { brand_slug: string | null; brand_name: string | null; brand_name_ar: string | null }, locale: Locale) =>
  row.brand_slug === null ? null : { slug: row.brand_slug, name: localName({ name: row.brand_name, name_ar: row.brand_name_ar }, locale) };

export async function getProduct(locale: Locale, id: string): Promise<ProductDetails | null> {
  // Row-level security decides whether this shopper may see the product.
  const userId = await getUserId();
  const [row, own] = await runAs(userId, async (db) => [await readProduct(db, id), userId ? await readSaved(db, id) : undefined] as const);
  if (!row) return null;
  if (row.status !== "published" && own?.custom_title) {
    const url = own.custom_url ?? row.product_url;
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
      brand: toListedBrand(own, locale) ?? (own.custom_brand_name ? { slug: null, name: own.custom_brand_name } : null),
      merchant: row.merchant,
      isListed: true,
      isSaved: true,
      isPersonal: true,
      isPublished: false,
      isPublic: false,
      submissionId: own.submission_id,
      url,
      store: storeName(url),
      categories: own.category_id
        ? [toCategory({ id: own.category_id, slug: own.category_slug!, name_en: own.category_name_en!, name_ar: own.category_name_ar! }, locale)]
        : [],
    };
  }
  // Nobody has described it yet, so there is nothing to show.
  if (!row.title) return null;
  const released = row.released_at ? Date.now() - row.released_at.getTime() : -1;
  return {
    id: row.id,
    title: row.title,
    photos: row.images.map((image) => image.id),
    description: row.description,
    price: toPrice(row),
    availability: row.availability,
    isNew: released >= 0 && released <= 30 * 86_400_000,
    brand: toListedBrand(row, locale),
    merchant: row.merchant,
    isListed: row.status === "published" || row.status === "pending",
    isSaved: own !== undefined,
    isPersonal: false,
    url: row.product_url,
    isPublished: row.status === "published",
    isPublic: row.status === "published" && (row.brand_id === null || row.brand_listing === "public"),
    submissionId: null,
    store: storeName(row.product_url),
    categories: row.categories.map((category) => toCategory(category, locale)),
  };
}

// Brands

export type BrandSearch = Omit<Functions["list_brands"]["args"], "p_limit">;

export async function listBrands(locale: Locale, search: BrandSearch, count: number): Promise<Page<BrandSummary>> {
  const rows = await call("list_brands", { ...search, p_limit: count + 1 });
  return toPage(rows, count, (row) => toBrand(row, locale));
}

export async function getMyBrands(locale: Locale, count: number): Promise<Page<BrandSummary>> {
  const rows = await call("my_brands", { p_limit: count + 1 });
  return toPage(rows, count, (row) => toBrand(row, locale));
}

export async function countFollowedBrands(): Promise<number> {
  const { count } = await asViewer((db) =>
    db
      .selectFrom("user_followed_brands as follow")
      .innerJoin("brands as brand", "brand.id", "follow.brand_id")
      .select(sql<number>`count(*)`.as("count"))
      .where("brand.status", "=", "published")
      .executeTakeFirstOrThrow(),
  );
  return count;
}

export async function getSuggestedBrands(locale: Locale, limit = 3): Promise<BrandSummary[]> {
  const rows = await call("suggested_brands", { p_limit: limit });
  return rows.map((row) => toBrand(row, locale));
}

export async function getPopularBrands(locale: Locale, limit = 3): Promise<BrandSummary[]> {
  const rows = await call("popular_brands", { p_limit: limit });
  return rows.map((row) => toBrand(row, locale));
}

export type BrandDetails = Omit<BrandSummary, "covers" | "productCount"> & {
  description: { text: string; lang: Locale } | null;
  websiteUrl: string | null;
  categories: Category[];
  /** Opens for people without an account too. */
  isPublic: boolean;
};

export async function getBrand(locale: Locale, slug: string): Promise<BrandDetails | null> {
  const userId = await getUserId();
  const [row, followed] = await runAs(userId, async (db) => {
    const found = await db
      .selectFrom("brands as brand")
      .leftJoin("brand_logos as logo", "logo.brand_id", "brand.id")
      .select((eb) => [
        "brand.id", "brand.slug", "brand.name", "brand.name_ar", "brand.description_en", "brand.description_ar", "brand.website_url",
        "brand.origin_country_code", "brand.verification", "brand.listing", "logo.id as logo_id",
        jsonArrayFrom(
          eb
            .selectFrom("brand_categories as link")
            .innerJoin("product_categories as category", "category.id", "link.category_id")
            .select(["category.id", "category.slug", "category.name_en", "category.name_ar"])
            .whereRef("link.brand_id", "=", "brand.id")
            .orderBy("category.sort_order"),
        ).as("categories"),
      ])
      .where("brand.slug", "=", slug)
      .where("brand.status", "=", "published")
      .executeTakeFirst();
    // Shoppers can read their own follows only, and visitors have none.
    const follow = found && userId
      ? await db.selectFrom("user_followed_brands").select("brand_id").where("brand_id", "=", found.id).executeTakeFirst()
      : undefined;
    return [found, follow !== undefined] as const;
  });
  if (!row) return null;
  // Show the other language rather than nothing, marked as such.
  const other: Locale = locale === "ar" ? "en" : "ar";
  const texts: Record<Locale, string | null> = { ar: row.description_ar, en: row.description_en };
  const lang = texts[locale] ? locale : other;
  return {
    id: row.id,
    slug: row.slug,
    name: localName(row, locale),
    logoUrl: photoUrl(row.logo_id && `logo-${row.logo_id}`),
    isEgyptian: row.origin_country_code === "EG",
    isVerified: row.verification === "verified",
    isFollowed: followed,
    isPublic: row.listing === "public",
    description: texts[lang] ? { text: texts[lang], lang } : null,
    websiteUrl: row.website_url,
    categories: row.categories.map((category) => toCategory(category, locale)),
  };
}

/** The categories this brand has published products in. Row-level security leaves out what this shopper may not see. */
export async function getBrandCategories(locale: Locale, brandId: string): Promise<Category[]> {
  const rows = await asViewer((db) =>
    db
      .selectFrom("product_categories as category")
      .select(["category.id", "category.slug", "category.name_en", "category.name_ar"])
      .where(({ exists, selectFrom }) => exists(
        selectFrom("product_category_links as link")
          .innerJoin("products as product", "product.id", "link.product_id")
          .select("link.product_id")
          .whereRef("link.category_id", "=", "category.id")
          .where("product.brand_id", "=", brandId)
          .where("product.status", "=", "published"),
      ))
      .orderBy("category.sort_order")
      .execute(),
  );
  return rows.map((row) => toCategory(row, locale));
}

// The site map

/** The most products it lists, newest first. A single file may hold 50,000 addresses, and each page has two. */
const mapLimit = 20_000;

/** Every brand and product page that opens without an account. The database is asked as a visitor, whoever is asking here. */
export async function listPublicPages(): Promise<{ path: string; updatedAt: string }[]> {
  const [brands, products] = await runAs(null, async (db) => [
    await db.selectFrom("brands").select(["slug", "updated_at"]).orderBy("created_at", "desc").limit(4_000).execute(),
    await db
      .selectFrom("products as product")
      .leftJoin("brands as brand", "brand.id", "product.brand_id")
      .select(["product.id", "product.title", "product.updated_at", "brand.slug as brand_slug"])
      .where("product.title", "is not", null)
      .orderBy("product.published_at", "desc")
      .limit(mapLimit)
      .execute(),
  ] as const);
  return [
    ...brands.map((row) => ({ path: `/brand/${row.slug}`, updatedAt: row.updated_at.toISOString() })),
    ...products.map((row) => ({
      path: productPath({ id: row.id, title: row.title ?? "", isPersonal: false, brand: { slug: row.brand_slug } }),
      updatedAt: row.updated_at.toISOString(),
    })),
  ];
}

// Saved products and collections

export async function getSaved(
  locale: Locale,
  search: Omit<Functions["my_saved"]["args"], "p_limit">,
  count: number,
): Promise<Page<ProductSummary>> {
  const rows = await call("my_saved", { ...search, p_limit: count + 1 });
  return toPage(rows, count, (row) => toProduct(row, locale));
}

export type Option = { value: string; label: string };

export async function getSavedFilters(locale: Locale): Promise<{ brands: Option[]; categories: Option[] }> {
  const rows = await call("my_saved_facets", {});
  const pick = (kind: string) =>
    rows.filter((row) => row.kind === kind).map((row) => ({ value: row.id, label: localName(row, locale) }));
  return { brands: pick("brand"), categories: pick("category") };
}

export type Collection = { id: string; name: string; count: number; covers: string[] };

export async function getCollections(id?: string): Promise<Collection[]> {
  const rows = await call("my_collections", { p_id: id });
  return rows.map((row) => ({ id: row.id, name: row.name, count: row.item_count, covers: row.covers }));
}
