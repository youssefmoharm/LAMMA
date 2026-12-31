import "server-only";
import type { Locale } from "@lamma/core/locales";
import type { AppRole, RecordStatus } from "@lamma/database/types";
import { sql } from "kysely";
import { jsonArrayFrom } from "kysely/helpers/postgres";
import { notFound } from "next/navigation";
import { cache } from "react";
import { runAs } from "@/lib/database";
import { staleBefore } from "@/features/catalogue";
import { asViewer, call, getUserId } from "@/lib/session";

export const statuses = ["pending", "published", "rejected", "archived"] as const satisfies readonly RecordStatus[];
export const rowLimit = 100;

export const getRoles = cache(async (): Promise<AppRole[]> => {
  const userId = await getUserId();
  if (!userId) return [];
  const rows = await runAs(userId, (db) => db.selectFrom("user_roles").select("role").where("user_id", "=", userId).execute());
  return rows.map((row) => row.role);
});

/** Hides the pages. The database refuses the operations on its own. */
export async function requireStaff(role?: AppRole): Promise<void> {
  const roles = await getRoles();
  if (roles.length === 0 || (role && !roles.includes(role))) notFound();
}

export type Overview = Record<
  | "accounts" | "new_accounts" | "saves" | "store_visits" | "brands" | "pending_brands"
  | "products" | "pending_products" | "stale_products" | "open_reports" | "links_added" | "failed_links",
  number
>;

export const getOverview = async () => (await call("admin_overview", {})) as Overview;

type ListQuery = { q?: string; status?: string };
const isStatus = (value: string | undefined): value is RecordStatus => statuses.includes(value as RecordStatus);
/** The same matching as shoppers get, so that spelling differences in Arabic do not hide a row. */
const matches = (column: string, query: string) => sql<boolean>`${sql.ref(column)} like all (private.search_patterns(${query}))`;
/** Escapes what LIKE would read as a wildcard. */
const like = (value: string) => `%${value.replace(/[\\%_]/g, "\\$&")}%`;

export function getAdminBrands({ q, status }: ListQuery) {
  return asViewer((db) => {
    let query = db
      .selectFrom("brands")
      .select(["id", "slug", "name", "name_ar", "website_domain", "status", "listing", "verification", "auto_listed_at"])
      .orderBy("updated_at", "desc")
      .limit(rowLimit);
    if (q) query = query.where(matches("search_text", q));
    if (isStatus(status)) query = query.where("status", "=", status);
    return query.execute();
  });
}

export function getAdminProducts({ q, status }: ListQuery) {
  return asViewer((db) => {
    let query = db
      .selectFrom("products as product")
      .leftJoin("brands as brand", "brand.id", "product.brand_id")
      .select([
        "product.id", "product.title", "product.canonical_url", "product.price", "product.original_price", "product.currency_code",
        "product.availability", "product.last_verified_at", "product.status", "brand.name as brand",
      ])
      .orderBy("product.updated_at", "desc")
      .limit(rowLimit);
    if (q) query = query.where((eb) => eb.or([matches("product.search_text", q), eb("product.canonical_url", "ilike", like(q))]));
    if (isStatus(status)) query = query.where("product.status", "=", status);
    if (status === "stale") {
      query = query
        .where("product.status", "=", "published")
        .where("product.price", "is not", null)
        .where("product.last_verified_at", "<", staleBefore());
    }
    return query.execute();
  });
}

export function getAdminBrand(id: string) {
  return asViewer((db) =>
    db
      .selectFrom("brands as brand")
      .leftJoin("brand_logos as logo", "logo.brand_id", "brand.id")
      .select((eb) => [
        "brand.id", "brand.slug", "brand.name", "brand.name_ar", "brand.description_en", "brand.description_ar", "brand.website_url",
        "brand.origin_country_code", "brand.status", "brand.verification", "brand.is_featured", "brand.listing", "logo.id as logo_id",
        jsonArrayFrom(eb.selectFrom("brand_categories as link").select("link.category_id").whereRef("link.brand_id", "=", "brand.id")).as("categories"),
      ])
      .where("brand.id", "=", id)
      .executeTakeFirst(),
  );
}

export function getAdminProduct(id: string) {
  return asViewer((db) =>
    db
      .selectFrom("products as product")
      .innerJoin("merchants as merchant", "merchant.id", "product.merchant_id")
      .select((eb) => [
        "product.id", "product.brand_id", "product.title", "product.description", "product.product_url", "product.price",
        "product.original_price", "product.currency_code", "product.availability", "product.status", "product.is_featured",
        "product.released_at", "product.last_verified_at", "merchant.name as merchant",
        jsonArrayFrom(
          eb.selectFrom("product_images as image").select("image.url").whereRef("image.product_id", "=", "product.id").orderBy("image.position"),
        ).as("images"),
        jsonArrayFrom(
          eb.selectFrom("product_category_links as link").select("link.category_id").whereRef("link.product_id", "=", "product.id"),
        ).as("categories"),
      ])
      .where("product.id", "=", id)
      .executeTakeFirst(),
  );
}

type Suggestion = {
  title?: string; description?: string | null; price?: number; currency_code?: string;
  brand_id?: string; brand_name?: string; category_id?: string; images?: string[]; image_url?: string;
};

/** What shoppers sent with a link nobody has described yet, newest first. A starting point for staff, not a fact. */
export async function getSuggestions(productId: string): Promise<Suggestion[]> {
  const rows = await asViewer((db) =>
    db
      .selectFrom("product_sources")
      .select("payload")
      .where("product_id", "=", productId)
      .where("payload", "is not", null)
      .orderBy("retrieved_at", "desc")
      .limit(6)
      .execute(),
  );
  return rows.map((row) => row.payload as Suggestion);
}

export const getReports = () => call("admin_reports", {});
export const getFailedLinks = () => call("admin_failed_links", {});
export const getStaff = () => call("admin_list_staff", {});

export function getBrandOptions() {
  return asViewer((db) =>
    db
      .selectFrom("brands")
      .select(["id as value", "name as label"])
      .where("status", "in", ["pending", "published"])
      .orderBy("name")
      .limit(1000)
      .execute(),
  );
}

export async function getCountryOptions(locale: Locale) {
  const rows = await asViewer((db) => db.selectFrom("countries").select(["code", "name_en", "name_ar"]).orderBy("name_en").execute());
  return rows.map((row) => ({ value: row.code, label: locale === "ar" ? row.name_ar : row.name_en }));
}

export function getAdminCategories() {
  return asViewer((db) =>
    db
      .selectFrom("product_categories")
      .select(["id", "slug", "name_en", "name_ar", "sort_order", "is_interest"])
      .orderBy("sort_order")
      .orderBy("slug")
      .execute(),
  );
}
