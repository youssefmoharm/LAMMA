import { slugify } from "@lamma/core/urls";

const uuid = "[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}";
const segment = new RegExp(`^(?:[a-z0-9-]+-)?(${uuid})$`);

type Named = { id: string; title: string; isPersonal: boolean; brand: { slug: string | null } | null };

/**
 * Where a product lives. The words are for people and search engines, and only
 * the id at the end counts. What a shopper typed for themselves stays out of it.
 */
export function productPath({ id, title, isPersonal, brand }: Named): string {
  const words = isPersonal ? "" : slugify(title) || brand?.slug;
  return `/product/${words ? `${words}-` : ""}${id}`;
}

/** The id in a product's address, or null when there is none. */
export const productIdOf = (value: string): string | null => segment.exec(value)?.[1] ?? null;
