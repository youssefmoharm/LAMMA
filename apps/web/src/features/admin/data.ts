import "server-only";
import type { Locale } from "@lamma/core/locales";
import type { Database } from "@lamma/core/database";
import { notFound } from "next/navigation";
import { cache } from "react";
import { unwrap } from "@/features/catalogue";
import { createClient } from "@/lib/supabase/server";

export type Role = Database["public"]["Enums"]["app_role"];
export type Status = Database["public"]["Enums"]["record_status"];
export const statuses = ["pending", "published", "rejected", "archived"] as const satisfies readonly Status[];
export const rowLimit = 100;

export const getRoles = cache(async (): Promise<Role[]> => {
  const supabase = await createClient();
  const { data: session } = await supabase.auth.getClaims();
  if (!session) return [];
  return unwrap(await supabase.from("user_roles").select("role").eq("user_id", session.claims.sub), "roles").map((row) => row.role);
});

/** Hides the pages. The database refuses the operations on its own. */
export async function requireStaff(role?: Role): Promise<void> {
  const roles = await getRoles();
  if (roles.length === 0 || (role && !roles.includes(role))) notFound();
}

export type Overview = Record<
  | "accounts" | "new_accounts" | "saves" | "store_visits" | "brands" | "pending_brands"
  | "products" | "pending_products" | "stale_products" | "open_reports" | "links_added" | "failed_links",
  number
>;

export async function getOverview(): Promise<Overview> {
  const supabase = await createClient();
  return unwrap(await supabase.rpc("admin_overview"), "the overview") as Overview;
}

type ListQuery = { q?: string; status?: string };
const isStatus = (value: string | undefined): value is Status => statuses.includes(value as Status);
/** Escapes what LIKE would read as a wildcard. */
const like = (value: string) => `%${value.replace(/[\\%_]/g, "\\$&")}%`;

/** A value inside an `or` filter, where commas and brackets would otherwise end it. */
const quoted = (value: string) => `"${value.replace(/["\\]/g, "\\$&")}"`;

export async function getAdminBrands({ q, status }: ListQuery) {
  const supabase = await createClient();
  let query = supabase
    .from("brands")
    .select("id, slug, name, name_ar, website_domain, status, verification, is_featured")
    .order("updated_at", { ascending: false })
    .limit(rowLimit);
  if (q) query = query.ilike("search_text", like(q.toLowerCase()));
  if (isStatus(status)) query = query.eq("status", status);
  return unwrap(await query, "brands");
}

export async function getAdminProducts({ q, status }: ListQuery) {
  const supabase = await createClient();
  let query = supabase
    .from("products")
    .select("id, title, canonical_url, price, original_price, currency_code, availability, last_verified_at, status, brands(name)")
    .order("updated_at", { ascending: false })
    .limit(rowLimit);
  if (q) query = query.or(`title.ilike.${quoted(like(q))},canonical_url.ilike.${quoted(like(q))}`);
  if (isStatus(status)) query = query.eq("status", status);
  if (status === "stale") {
    query = query
      .eq("status", "published")
      .not("price", "is", null)
      .lt("last_verified_at", new Date(Date.now() - 14 * 86_400_000).toISOString());
  }
  return unwrap(await query, "products");
}

export async function getAdminBrand(id: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("brands")
    .select(
      `id, slug, name, name_ar, description_en, description_ar, website_url, logo_path, origin_country_code, status,
       verification, is_featured, brand_categories(category_id)`,
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("Could not load the brand", { cause: error });
  return data;
}

export async function getAdminProduct(id: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("products")
    .select(
      `id, brand_id, title, description, product_url, price, original_price, currency_code, availability, status,
       is_featured, released_at, last_verified_at, merchants!inner(name), product_images(url, position),
       product_category_links(category_id)`,
    )
    .eq("id", id)
    .order("position", { referencedTable: "product_images" })
    .maybeSingle();
  if (error) throw new Error("Could not load the product", { cause: error });
  return data;
}

/** What a shopper sent with a link nobody has described yet. A starting point for staff, not a fact. */
export async function getSuggestion(productId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("product_sources")
    .select("payload")
    .eq("product_id", productId)
    .order("retrieved_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error("Could not load what was sent", { cause: error });
  return (data?.payload ?? {}) as {
    title?: string; description?: string | null; price?: number; currency_code?: string;
    brand_id?: string; brand_name?: string; category_id?: string; images?: string[]; image_url?: string;
  };
}

export async function getReports() {
  const supabase = await createClient();
  return unwrap(await supabase.rpc("admin_reports"), "reports");
}

export async function getFailedLinks() {
  const supabase = await createClient();
  return unwrap(await supabase.rpc("admin_failed_links"), "links");
}

export async function getBrandOptions() {
  const supabase = await createClient();
  const rows = unwrap(
    await supabase.from("brands").select("id, name").in("status", ["pending", "published"]).order("name").limit(1000),
    "brands",
  );
  return rows.map((row) => ({ value: row.id, label: row.name }));
}

export async function getCountryOptions(locale: Locale) {
  const supabase = await createClient();
  const rows = unwrap(await supabase.from("countries").select("code, name_en, name_ar").order("name_en"), "countries");
  return rows.map((row) => ({ value: row.code, label: locale === "ar" ? row.name_ar : row.name_en }));
}

export async function getAdminCategories() {
  const supabase = await createClient();
  return unwrap(
    await supabase.from("product_categories").select("id, slug, name_en, name_ar, sort_order, is_interest").order("sort_order").order("slug"),
    "categories",
  );
}

export async function getStaff() {
  const supabase = await createClient();
  return unwrap(await supabase.rpc("admin_list_staff"), "staff");
}
