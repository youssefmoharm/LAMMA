import "server-only";
import { staleBefore, toPrice, type ProductDetails } from "@/features/catalogue";
import { catalogueHost } from "@/lib/stores/cached";
import { asViewer, call } from "@/lib/session";

// What the review page lists. Nothing here waits for staff before shoppers see it.

/** How many of each kind one page shows. */
export const reviewLimit = 20;

export const getBrandQueue = () => call("admin_brand_queue", { p_limit: reviewLimit });
export type QueuedBrand = Awaited<ReturnType<typeof getBrandQueue>>[number];

export async function getReviewCounts(): Promise<{ brands: number; duplicates: number }> {
  const [counts] = await call("admin_review_counts", {});
  return counts ?? { brands: 0, duplicates: 0 };
}

/** Whether a brand's products can show up by themselves, or only a link to its site. */
export async function getCatalogueState(website: string): Promise<"open" | "none" | "failed"> {
  const found = await catalogueHost(website);
  return found === "failed" ? "failed" : found.host ? "open" : "none";
}

export type PairedProduct = Pick<ProductDetails, "id" | "url" | "price"> & {
  title: string | null; photo: string | null; brand: string | null; isPublished: boolean; checkedAt: Date | null;
};
export type Pair = { reason: string; products: [PairedProduct, PairedProduct] };

export async function getDuplicates(): Promise<Pair[]> {
  const pairs = await call("admin_duplicates", { p_limit: reviewLimit });
  if (!pairs.length) return [];
  const ids = [...new Set(pairs.flatMap((pair) => [pair.first_id, pair.second_id]))];
  const rows = await asViewer((db) =>
    db
      .selectFrom("products as product")
      .leftJoin("brands as brand", "brand.id", "product.brand_id")
      .select((eb) => [
        "product.id", "product.title", "product.product_url", "product.price", "product.original_price", "product.currency_code",
        "product.last_verified_at", "product.status", "brand.name as brand",
        eb.selectFrom("product_images as image").select("image.id").whereRef("image.product_id", "=", "product.id").orderBy("image.position").limit(1).as("photo"),
      ])
      .where("product.id", "in", ids)
      .execute(),
  );
  const products = new Map(rows.map((row): [string, PairedProduct] => [row.id, {
    id: row.id, title: row.title, url: row.product_url, photo: row.photo, brand: row.brand,
    isPublished: row.status === "published", checkedAt: row.last_verified_at, price: toPrice(row),
  }]));
  return pairs.flatMap(({ first_id, second_id, reason }) => {
    const first = products.get(first_id), second = products.get(second_id);
    return first && second ? [{ reason, products: [first, second] as [PairedProduct, PairedProduct] }] : [];
  });
}

/** The published prices checked longest ago, out of date ones only. */
export function getOldPrices() {
  return asViewer((db) =>
    db
      .selectFrom("products as product")
      .leftJoin("brands as brand", "brand.id", "product.brand_id")
      .select(["product.id", "product.title", "product.product_url", "product.price", "product.currency_code", "product.last_verified_at", "brand.name as brand"])
      .where("product.status", "=", "published")
      .where("product.price", "is not", null)
      .where("product.last_verified_at", "<", staleBefore())
      .orderBy("product.last_verified_at")
      .limit(reviewLimit)
      .execute(),
  );
}

export const getBrandReviews = (brand: string) => call("admin_brand_reviews", { p_brand: brand });
