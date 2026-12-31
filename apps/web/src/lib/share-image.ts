import "server-only";
import { symbol, wordmark } from "@lamma/core/brand";
import sharp from "sharp";
import { FetchFailure } from "@/lib/links/safe-fetch";

const width = 1200;
const height = 630;
/** The photo's side. The rest is LAMMA's. */
const photoWidth = 560;
const [forest, lime, ivory] = ["#183C35", "#D8F36A", "#F7F5EF"];

const place = (viewBox: string, x: number, y: number, size: { width: number; height: number }, paths: string) =>
  `<svg x="${x}" y="${y}" width="${size.width}" height="${size.height}" viewBox="${viewBox}">${paths}</svg>`;

const backdrop = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
  <rect width="${width}" height="${height}" fill="${forest}"/>
  ${place(symbol.viewBox, 190, 150, { width: 260, height: 220 }, `<path d="${symbol.frame + symbol.sweep}" fill="${ivory}"/><path d="${symbol.star}" fill="${lime}"/>`)}
  ${place(wordmark.viewBox, 190, 420, { width: 260, height: 60 }, `<path d="${wordmark.path}" fill="${ivory}"/>`)}
</svg>`);

/**
 * The shop's photo beside LAMMA's mark. A JPEG, because some chat apps still
 * show no WebP. As on product cards, tall photos fill their frame and others
 * are shown whole. It carries no price: chats keep pictures for months.
 */
export async function drawShareImage(photo: Buffer): Promise<Buffer> {
  try {
    const upright = await sharp(photo, { limitInputPixels: 50_000_000 }).rotate().resize({ width: 1400, height: 1400, fit: "inside", withoutEnlargement: true }).toBuffer({ resolveWithObject: true });
    const fit = upright.info.width / upright.info.height > 0.92 ? "contain" : "cover";
    const framed = await sharp(upright.data).resize({ width: photoWidth, height, fit, background: ivory }).flatten({ background: ivory }).toBuffer();
    return await sharp(backdrop).composite([{ input: framed, left: width - photoWidth, top: 0 }]).jpeg({ quality: 82 }).toBuffer();
  } catch (error) {
    throw new FetchFailure("wrong_type", { cause: error });
  }
}
