import "server-only";
import { asViewer, call } from "@/lib/session";

const uuid = "([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})";
export const shopKey = new RegExp(`^(?:${uuid}|saved-${uuid}|found-${uuid}-(\\d{1,2})|shared-${uuid}-${uuid})$`);
export const storedKey = new RegExp(`^(avatar|logo)-${uuid}$`);

/** A shared cache would keep showing a picture to people who may not see its brand. */
const isOpen = (brand: { status: string | null; listing: string | null }) => brand.status === "published" && brand.listing === "public";

/** A picture LAMMA keeps itself. A new one gets a new id, so a browser never has to ask twice. */
export function findStored(kind: string, id: string): Promise<{ photo: Buffer; shared: boolean } | null> {
  return asViewer(async (db) => {
    if (kind === "avatar") {
      const row = await db.selectFrom("user_avatars").select("photo").where("id", "=", id).executeTakeFirst();
      return row ? { photo: row.photo, shared: false } : null;
    }
    const row = await db
      .selectFrom("brand_logos as logo")
      .innerJoin("brands as brand", "brand.id", "logo.brand_id")
      .select(["logo.photo", "brand.status", "brand.listing"])
      .where("logo.id", "=", id)
      .executeTakeFirst();
    return row ? { photo: row.photo, shared: isOpen(row) } : null;
  });
}

/**
 * Turns a key into the shop's address for that photo. Row-level security
 * decides what this visitor may see, and an address is never taken from the
 * request, so this cannot be used to fetch anything else.
 */
export async function findAtShop([, image, saved, submission, index, share, product]: string[]): Promise<{ url: string; shared: boolean } | null> {
  if (share) {
    // Only for whoever holds the link, and only until its owner takes it back.
    const url = await call("shared_photo", { p_key: share, p_product: product! });
    return url ? { url, shared: false } : null;
  }
  return asViewer(async (db) => {
    if (image) {
      const row = await db
        .selectFrom("product_images as image")
        .innerJoin("products as product", "product.id", "image.product_id")
        .leftJoin("brands as brand", "brand.id", "product.brand_id")
        .select(["image.url", "product.status", "product.brand_id", "brand.status as brand_status", "brand.listing"])
        .where("image.id", "=", image)
        .executeTakeFirst();
      if (!row) return null;
      const open = row.brand_id === null || isOpen({ status: row.brand_status, listing: row.listing });
      return { url: row.url, shared: row.status === "published" && open };
    }
    if (saved) {
      const row = await db.selectFrom("saved_products").select("custom_image_url as url").where("product_id", "=", saved).executeTakeFirst();
      return row?.url ? { url: row.url, shared: false } : null;
    }
    const row = await db.selectFrom("url_submissions").select("extracted").where("id", "=", submission!).executeTakeFirst();
    const url = (row?.extracted as { images?: string[] } | null | undefined)?.images?.[Number(index)];
    return url ? { url, shared: false } : null;
  });
}
