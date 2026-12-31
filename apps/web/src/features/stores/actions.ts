"use server";

import { canonicalUrl } from "@lamma/core/urls";
import { getLocale } from "next-intl/server";
import { refresh } from "next/cache";
import { z } from "zod";
import { beginSubmission } from "@/features/adding/submissions";
import { attempt, runAs } from "@/lib/database";
import { FetchFailure } from "@/lib/links/safe-fetch";
import { call, getUserId } from "@/lib/session";
import { lookUp, type StoreProduct } from "@/lib/stores/catalogue";
import { getStore, getStoreHost, shopForOptions, type ShopFor } from "./data";

export async function setShopFor(value: ShopFor): Promise<void> {
  const parsed = z.enum(shopForOptions).safeParse(value);
  const userId = await getUserId();
  if (!parsed.success || !userId) return;
  await runAs(userId, (db) => db.updateTable("user_profiles").set({ shop_for: parsed.data }).where("id", "=", userId).execute());
  refresh();
}

/** Files what the store said under this submission, and saves it. Returns the product's id. */
async function keep(submission: string, product: StoreProduct, brand: string): Promise<string> {
  const { title, url, photo } = product;
  const price = product.price && !product.price.from ? product.price : null;
  const stated = { title, brand, price: price?.amount ?? null };
  await call("finish_submission", {
    p_id: submission, p_status: "extracted", p_reason: "", p_canonical: canonicalUrl(new URL(url)), p_final: url,
    p_extracted: {
      ...stated, description: null, currency: price?.currency ?? null, availability: product.inStock ? "in_stock" : "out_of_stock",
      images: photo ? [photo] : [], siteName: brand, isProduct: true,
    },
  });
  return call("save_submission", { p_id: submission, p: { ...stated, currency_code: price?.currency ?? null, photo: photo ? 0 : null } });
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
  // From here it is a link this shopper adds, under the same limits, counted before the store is asked.
  const home = `https://${found.host}/`;
  const submission = await beginSubmission({ p_url: home, p_canonical: home, p_channel: "paste", p_kind: "product" });
  if (!submission) return { error: "limit" };
  const product = await lookUp(found.host, storeId, locale).catch((error: unknown) => {
    if (!(error instanceof FetchFailure)) throw error;
    return error.reason;
  }) ?? "not_found";
  if (typeof product === "string") {
    await call("finish_submission", { p_id: submission, p_status: "failed", p_reason: product, p_extracted: null });
    return { error: "failed" };
  }
  const { data: id, error } = await attempt(keep(submission, product, store.name));
  return error ? { error: "failed" } : { id };
}
