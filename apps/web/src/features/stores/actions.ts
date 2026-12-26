"use server";

import { canonicalUrl } from "@lamma/core/urls";
import { getLocale } from "next-intl/server";
import { refresh } from "next/cache";
import { z } from "zod";
import { attempt, runAs } from "@/lib/database";
import { FetchFailure } from "@/lib/links/safe-fetch";
import { call, getUserId } from "@/lib/session";
import { lookUp } from "@/lib/stores/catalogue";
import { getStore, getStoreHost, shopForOptions, type ShopFor } from "./data";

export async function setShopFor(value: ShopFor): Promise<void> {
  const parsed = z.enum(shopForOptions).safeParse(value);
  const userId = await getUserId();
  if (!parsed.success || !userId) return;
  await runAs(userId, (db) => db.updateTable("user_profiles").set({ shop_for: parsed.data }).where("id", "=", userId).execute());
  refresh();
}

/**
 * Keeps one product from a brand's own store. The details are read again from
 * the store rather than taken from the browser. Returns the product's id.
 */
export async function saveFromStore(brandId: string, storeId: string): Promise<{ id: string } | { error: "failed" | "limit" }> {
  if (!z.uuid().safeParse(brandId).success || !z.string().max(200).safeParse(storeId).success) return { error: "failed" };
  const locale = await getLocale();
  const store = await getStore(locale, brandId);
  const found = store && (await getStoreHost(store));
  if (!store || !found || found === "failed" || !found.host) return { error: "failed" };
  const product = await lookUp(found.host, storeId, locale).catch((error: unknown) => {
    if (!(error instanceof FetchFailure)) throw error;
    return null;
  });
  if (!product) return { error: "failed" };
  const link = canonicalUrl(new URL(product.url));
  // From here it is a link this shopper added, under the same limits.
  const begun = await attempt(call("begin_submission", { p_url: product.url, p_canonical: link, p_channel: "paste", p_kind: "product" }));
  if (begun.error) return { error: begun.error.hint === "rate_limit" ? "limit" : "failed" };
  const price = product.price && !product.price.from ? product.price : null;
  const { data: id, error } = await attempt((async () => {
    await call("finish_submission", {
      p_id: begun.data, p_status: "extracted", p_reason: "",
      p_extracted: {
        title: product.title, description: null, brand: store.name, price: price?.amount ?? null, currency: price?.currency ?? null,
        availability: product.inStock ? "in_stock" : "out_of_stock", images: product.photo ? [product.photo] : [], siteName: store.name, isProduct: true,
      },
    });
    return call("save_submission", {
      p_id: begun.data,
      p: { title: product.title, brand: store.name, price: price?.amount ?? null, currency_code: price?.currency ?? null, photo: product.photo ? 0 : null },
    });
  })());
  return error ? { error: "failed" } : { id };
}
