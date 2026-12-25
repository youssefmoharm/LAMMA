import "server-only";
import type { Locale } from "next-intl";
import { createClient } from "@/lib/supabase/server";

export type Category = { id: string; name: string };
export type Brand = { id: string; name: string; websiteUrl: string | null; isEgyptian: boolean };

const brandColumns = "id, name, name_ar, website_url, origin_country_code" as const;
type BrandRow = {
  id: string;
  name: string;
  name_ar: string | null;
  website_url: string | null;
  origin_country_code: string | null;
};
const toBrand = (row: BrandRow, locale: Locale): Brand => ({
  id: row.id,
  name: (locale === "ar" && row.name_ar) || row.name,
  websiteUrl: row.website_url,
  isEgyptian: row.origin_country_code === "EG",
});

function unwrap<T>(result: { data: T | null; error: { message: string } | null }, what: string): T {
  if (result.error || result.data === null) {
    throw new Error(`Could not load ${what}`, { cause: result.error });
  }
  return result.data;
}

export async function getInterestOptions(locale: Locale): Promise<Category[]> {
  const supabase = await createClient();
  const rows = unwrap(
    await supabase.from("product_categories").select("id, name_en, name_ar").eq("is_interest", true).order("sort_order"),
    "categories",
  );
  return rows.map((row) => ({ id: row.id, name: locale === "ar" ? row.name_ar : row.name_en }));
}

export async function getInterestIds(): Promise<string[]> {
  const supabase = await createClient();
  const rows = unwrap(await supabase.from("user_interests").select("category_id"), "interests");
  return rows.map((row) => row.category_id);
}

/** Published brands, featured first. Paging arrives with search in Phase 2. */
export async function getBrands(locale: Locale, limit = 60): Promise<Brand[]> {
  const supabase = await createClient();
  const rows = unwrap(
    await supabase
      .from("brands")
      .select(brandColumns)
      .eq("status", "published")
      .order("is_featured", { ascending: false })
      .order("name")
      .limit(limit),
    "brands",
  );
  return rows.map((row) => toBrand(row, locale));
}

export async function getFollowedBrandIds(): Promise<Set<string>> {
  const supabase = await createClient();
  const rows = unwrap(await supabase.from("user_followed_brands").select("brand_id"), "followed brands");
  return new Set(rows.map((row) => row.brand_id));
}

export async function getFollowedBrands(locale: Locale, limit = 200): Promise<{ brands: Brand[]; total: number }> {
  const supabase = await createClient();
  const result = await supabase
    .from("user_followed_brands")
    .select(`created_at, brands!inner(${brandColumns})`, { count: "exact" })
    .order("created_at", { ascending: false })
    .limit(limit);
  const rows = unwrap(result, "followed brands");
  return { brands: rows.map((row) => toBrand(row.brands, locale)), total: result.count ?? rows.length };
}
