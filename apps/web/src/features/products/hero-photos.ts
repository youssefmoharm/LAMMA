import { pageSize } from "@/lib/query";

/**
 * Two photos to open a page with. They come from further down the list, so that
 * they are not repeated right below, and stay the same when the list grows. A
 * photo two products share counts once.
 */
export const heroPhotos = (items: { photo: string | null }[]): string[] =>
  [...new Set(items.slice(0, pageSize).flatMap(({ photo }) => photo ?? []))].slice(-2);
