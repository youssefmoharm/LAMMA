import "server-only";
import { getLocale } from "next-intl/server";
import { cache } from "react";
import { getProduct } from "@/features/catalogue";
import { productIdOf } from "@/lib/paths";

/** The product at this address, read once per request. */
export const loadProduct = cache(async (segment: string) => {
  const id = productIdOf(segment);
  return id ? getProduct(await getLocale(), id) : null;
});
