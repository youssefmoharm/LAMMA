import { createHash } from "node:crypto";
import { parsePublicUrl } from "@lamma/core/urls";
import { mayLoadPhoto, photoWindow } from "@/lib/auth/limits";
import { fetchPhoto, resizePhoto } from "@/lib/links/photo";
import { FetchFailure } from "@/lib/links/safe-fetch";
import { photoWidths } from "@/lib/photo-widths";
import { asViewer, getUserId } from "@/lib/session";

export const maxDuration = 20;

const uuid = "([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})";
const shopKey = new RegExp(`^(?:${uuid}|saved-${uuid}|found-${uuid}-(\\d{1,2}))$`);
const storedKey = new RegExp(`^(avatar|logo)-${uuid}$`);

/** A picture LAMMA keeps itself. A new one gets a new id, so a browser never has to ask twice. */
function findStored(kind: string, id: string): Promise<{ photo: Buffer; shared: boolean } | null> {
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
    return row ? { photo: row.photo, shared: row.status === "published" && row.listing === "public" } : null;
  });
}

/**
 * Turns a key into the shop's address for that photo. Row-level security
 * decides what this visitor may see, and an address is never taken from the
 * request, so this cannot be used to fetch anything else.
 */
function findAtShop([, image, saved, submission, index]: string[]): Promise<{ url: string; shared: boolean } | null> {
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
      // A shared cache would keep showing it to people who may not see the brand.
      const open = row.brand_id === null || (row.brand_status === "published" && row.listing === "public");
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

const missing = (cache: string) => new Response(null, { status: 404, headers: { "Cache-Control": cache } });
const picture = (body: Buffer, headers: Record<string, string>) =>
  new Response(new Uint8Array(body), { headers: { "Content-Type": "image/webp", ...headers } });

export async function GET(request: Request, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const [, kind, id] = storedKey.exec(key) ?? [];
  if (kind && id) {
    const stored = await findStored(kind, id);
    if (!stored) return missing("no-store");
    return picture(stored.photo, {
      "Cache-Control": stored.shared ? "public, max-age=31536000, s-maxage=31536000, immutable" : "private, max-age=604800, immutable",
    });
  }

  const parts = shopKey.exec(key);
  const width = Number(new URL(request.url).searchParams.get("w"));
  if (!parts || !photoWidths.some((allowed) => allowed === width)) return missing("no-store");
  const photo = await findAtShop(parts);
  const url = photo && parsePublicUrl(photo.url);
  if (!photo || !url) return missing("no-store");

  // A shared photo's key changes whenever the photo does. A personal key does
  // not, so the browser asks each time and is told when nothing changed.
  const cache = photo.shared ? "public, max-age=604800, s-maxage=2592000, stale-while-revalidate=604800" : "private, no-cache";
  const etag = `"${createHash("sha256").update(`${width} ${url}`).digest("base64url").slice(0, 27)}"`;
  if (request.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers: { ETag: etag, "Cache-Control": cache } });
  // Everything above is one small lookup. From here it costs the shop a visit and LAMMA a redraw.
  if (!(await mayLoadPhoto(await getUserId()))) {
    return new Response(null, { status: 429, headers: { "Cache-Control": "no-store", "Retry-After": String(photoWindow) } });
  }
  try {
    return picture(await resizePhoto(await fetchPhoto(url), width), { "Cache-Control": cache, ETag: etag });
  } catch (error) {
    if (!(error instanceof FetchFailure)) throw error;
    // Remembered briefly, so that a shop with a broken photo is not asked on every view.
    return missing(photo.shared ? "public, max-age=300" : "private, max-age=300");
  }
}
