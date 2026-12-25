import sharp from "sharp";
import { imageType } from "@/lib/image-type";
import { FetchFailure, safeFetch } from "./safe-fetch";

/** Fetches a shop's photo. The type is decided by its bytes, never by its label. */
export async function fetchPhoto(url: URL): Promise<Buffer> {
  const { body } = await safeFetch(url, { accept: "image/webp,image/jpeg,image/png", type: /^(?:image\/|application\/octet-stream)/i, maxBytes: 12_000_000 });
  if (!imageType(body)) throw new FetchFailure("wrong_type");
  return body;
}

/** Redraws a photo at a given width. What comes out is always a plain WebP, whatever went in. */
export async function resizePhoto(photo: Buffer, width: number): Promise<Buffer> {
  try {
    return await sharp(photo, { limitInputPixels: 50_000_000 })
      .rotate()
      .resize({ width, withoutEnlargement: true })
      .webp({ quality: 78 })
      .toBuffer();
  } catch (error) {
    throw new FetchFailure("wrong_type", { cause: error });
  }
}
