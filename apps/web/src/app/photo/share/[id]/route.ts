import { parsePublicUrl } from "@lamma/core/urls";
import { z } from "zod";
import { mayDrawShareImage } from "@/lib/auth/limits";
import { runAs } from "@/lib/database";
import { fetchPhoto } from "@/lib/links/photo";
import { FetchFailure } from "@/lib/links/safe-fetch";
import { drawShareImage } from "@/lib/share-image";

export const maxDuration = 20;

const missing = (status: number, cache = "no-store") => new Response(null, { status, headers: { "Cache-Control": cache } });

/**
 * The picture a shared product shows in a chat. Always asked for as a visitor,
 * so the database only finds photos of products that anybody may see.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return missing(404);
  const row = await runAs(null, (db) =>
    db
      .selectFrom("product_images as image")
      .innerJoin("products as product", "product.id", "image.product_id")
      .select("image.url")
      .where("image.id", "=", id)
      .executeTakeFirst(),
  );
  const url = row && parsePublicUrl(row.url);
  if (!url) return missing(404);
  if (!(await mayDrawShareImage())) return missing(429);
  try {
    const image = await drawShareImage(await fetchPhoto(url));
    return new Response(new Uint8Array(image), {
      headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=604800, s-maxage=2592000, stale-while-revalidate=604800" },
    });
  } catch (error) {
    if (!(error instanceof FetchFailure)) throw error;
    return missing(404, "public, max-age=300");
  }
}
