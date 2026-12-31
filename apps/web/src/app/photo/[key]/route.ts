import { createHash } from "node:crypto";
import { parsePublicUrl } from "@lamma/core/urls";
import { mayLoadPhoto, photoWindow } from "@/lib/links/limits";
import { fetchPhoto, resizePhoto } from "@/lib/links/photo";
import { FetchFailure } from "@/lib/links/safe-fetch";
import { photoWidths } from "@/lib/photo-widths";
import { getUserId } from "@/lib/session";
import { findAtShop, findStored, shopKey, storedKey } from "./find";

export const maxDuration = 20;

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
