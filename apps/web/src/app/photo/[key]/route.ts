import { createHash } from "node:crypto";
import { parsePublicUrl } from "@lamma/core/urls";
import { fetchPhoto, resizePhoto } from "@/lib/links/photo";
import { FetchFailure } from "@/lib/links/safe-fetch";
import { photoWidths } from "@/lib/photo-widths";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 20;

const uuid = "[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}";
const keys = new RegExp(`^(?:(${uuid})|saved-(${uuid})|found-(${uuid})-(\\d{1,2}))$`);

/**
 * Turns a key into the shop's address for that photo. Row-level security
 * decides what this visitor may see, and an address is never taken from the
 * request, so this cannot be used to fetch anything else.
 */
async function find(key: string): Promise<{ url: string; shared: boolean } | null> {
  const [, image, saved, submission, index] = keys.exec(key) ?? [];
  const supabase = await createClient();
  if (image) {
    const { data } = await supabase.from("product_images").select("url, products!inner(status)").eq("id", image).maybeSingle();
    return data && { url: data.url, shared: data.products.status === "published" };
  }
  if (saved) {
    const { data } = await supabase.from("saved_products").select("custom_image_url").eq("product_id", saved).maybeSingle();
    return data?.custom_image_url ? { url: data.custom_image_url, shared: false } : null;
  }
  if (submission) {
    const { data } = await supabase.from("url_submissions").select("extracted").eq("id", submission).maybeSingle();
    const images = (data?.extracted as { images?: string[] } | null)?.images;
    const url = images?.[Number(index)];
    return url ? { url, shared: false } : null;
  }
  return null;
}

const missing = (cache: string) => new Response(null, { status: 404, headers: { "Cache-Control": cache } });

export async function GET(request: Request, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const width = Number(new URL(request.url).searchParams.get("w"));
  if (!photoWidths.some((allowed) => allowed === width)) return missing("no-store");
  const photo = await find(key);
  const url = photo && parsePublicUrl(photo.url);
  if (!photo || !url) return missing("no-store");

  // A shared photo's key changes whenever the photo does. A personal key does
  // not, so the browser asks each time and is told when nothing changed.
  const cache = photo.shared ? "public, max-age=604800, s-maxage=2592000, stale-while-revalidate=604800" : "private, no-cache";
  const etag = `"${createHash("sha256").update(`${width} ${url}`).digest("base64url").slice(0, 27)}"`;
  if (request.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers: { ETag: etag, "Cache-Control": cache } });
  try {
    const body = await resizePhoto(await fetchPhoto(url), width);
    return new Response(new Uint8Array(body), { headers: { "Content-Type": "image/webp", "Cache-Control": cache, ETag: etag } });
  } catch (error) {
    if (!(error instanceof FetchFailure)) throw error;
    // Remembered briefly, so that a shop with a broken photo is not asked on every view.
    return missing(photo.shared ? "public, max-age=300" : "private, max-age=300");
  }
}
