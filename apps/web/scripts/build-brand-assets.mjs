// Exports every logo asset from the geometry in packages/core/src/brand.ts.
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { colors, symbol, wordmark, wordmarkArabic } from "../../../packages/core/src/brand.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const out = `${root}public/brand/`;
await mkdir(out, { recursive: true });

const themes = {
  light: { main: colors.forest, star: colors.lime },
  dark: { main: colors.ivory, star: colors.lime },
  mono: { main: colors.ink, star: colors.ink },
};
const svg = (w, h, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${body}</svg>\n`;
const place = (body, x, y, scale) => `<g transform="translate(${x} ${y}) scale(${scale})">${body}</g>`;
const mark = (t) => `<path fill="${t.main}" d="${symbol.frame}${symbol.sweep}"/><path fill="${t.star}" d="${symbol.star}"/>`;
const word = (t) => `<path fill="${t.main}" d="${wordmark.path}"/>`;
const arabic = (t) => `<path fill="${t.main}" d="${wordmarkArabic.path}"/>`;

const horizontal = (t) => svg(2090, 560, place(mark(t), 0, 6, 0.677) + place(word(t), 930, 200, 0.876));
const stacked = (t) => svg(1324, 1130, place(mark(t), 70, 0, 1) + place(word(t), 0, 946, 1));
const bilingual = (t) =>
  svg(1324, 1560, place(mark(t), 70, 0, 1) + place(word(t), 0, 946, 1) + place(arabic(t), 662 - (wordmarkArabic.width * 0.36) / 2, 1200, 0.36));

for (const [name, theme] of Object.entries(themes)) {
  await writeFile(`${out}symbol-${name}.svg`, svg(symbol.width, symbol.height, mark(theme)));
  await writeFile(`${out}wordmark-${name}.svg`, svg(wordmark.width, wordmark.height, word(theme)));
  await writeFile(`${out}wordmark-ar-${name}.svg`, svg(wordmarkArabic.width, wordmarkArabic.height, arabic(theme)));
  await writeFile(`${out}lockup-horizontal-${name}.svg`, horizontal(theme));
  await writeFile(`${out}lockup-stacked-${name}.svg`, stacked(theme));
  await writeFile(`${out}lockup-bilingual-${name}.svg`, bilingual(theme));
}

/** Symbol centred on forest. `fill` is the share of the width it occupies. */
const icon = (size, fill, radius = 0) => {
  const scale = (size * fill) / symbol.width;
  return svg(size, size,
    `<rect width="${size}" height="${size}" rx="${radius}" fill="${colors.forest}"/>` +
    place(mark(themes.dark), (size * (1 - fill)) / 2, (size - symbol.height * scale) / 2, scale));
};
const png = (source, path) => sharp(Buffer.from(source)).png().toFile(path);

await writeFile(`${root}src/app/icon.svg`, icon(512, 0.8, 104));
await png(icon(180, 0.7), `${root}src/app/apple-icon.png`);
await png(icon(192, 0.7), `${out}icon-192.png`);
await png(icon(512, 0.7), `${out}icon-512.png`);
await png(icon(512, 0.56), `${out}icon-maskable-512.png`);
await png(icon(1024, 0.6), `${out}avatar-1024.png`);
await png(
  svg(1200, 630, `<rect width="1200" height="630" fill="${colors.forest}"/>` + place(stacked(themes.dark), 390, 136, 420 / 1324)),
  `${root}src/app/opengraph-image.png`,
);
