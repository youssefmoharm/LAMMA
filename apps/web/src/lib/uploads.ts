import "server-only";
import sharp from "sharp";
import { imageType } from "./image-type";

export const maxUploadBytes = 2 * 1024 * 1024;

const shapes = {
  avatar: { width: 320, height: 320, fit: "cover" },
  logo: { width: 320, height: 320, fit: "inside", withoutEnlargement: true },
} as const;

/** The file somebody chose, or null when they left the field alone. */
export function uploaded(form: FormData, name: string): File | null {
  const file = form.get(name);
  return file instanceof File && file.size > 0 ? file : null;
}

/**
 * Redraws a picture as a small WebP, which also drops where and when a photo
 * was taken. Null when the bytes are not a JPG, PNG or WebP, whatever the name
 * says.
 */
export async function redraw(file: File, shape: keyof typeof shapes): Promise<Buffer | null> {
  const picture = Buffer.from(await file.arrayBuffer());
  if (!imageType(picture)) return null;
  try {
    return await sharp(picture, { limitInputPixels: 50_000_000 }).rotate().resize(shapes[shape]).webp({ quality: 85 }).toBuffer();
  } catch {
    return null;
  }
}
