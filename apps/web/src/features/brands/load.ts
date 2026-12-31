import "server-only";
import { getLocale } from "next-intl/server";
import { cache } from "react";
import { getBrand } from "@/features/catalogue";

/** The brand at this address, read once per request. */
export const loadBrand = cache(async (slug: string) => getBrand(await getLocale(), slug));
