import "server-only";
import type { Locale } from "@lamma/core/locales";
import { siteDomain } from "@lamma/core/urls";
import { getLocale } from "next-intl/server";
import { cache } from "react";
import { z } from "zod";
import { localName, toPage, toProduct, type Page, type ProductSummary } from "@/features/catalogue";
import { call } from "@/lib/session";

/** What the owner of a collection decides about its link, and what that means for each product. */
export type CollectionSharing = {
  /** Null while the collection is private. */
  key: string | null;
  includesOwn: boolean;
  /** Products everybody can see on LAMMA. */
  listed: number;
  /** Products only the owner has described. A link shows them when they say so. */
  own: number;
  /** Products no link shows. */
  hidden: number;
};

export async function getCollectionSharing(id: string): Promise<CollectionSharing | null> {
  const [row] = await call("my_collection_sharing", { p_id: id });
  return row
    ? { key: row.key, includesOwn: row.includes_own, listed: row.listed_count, own: row.own_count, hidden: row.hidden_count }
    : null;
}

export type SharedCollection = { key: string; name: string; count: number; cover: string | null };

/** The collection a link opens, read once per request, or null when the link is wrong or was taken back. */
export const loadShared = cache(async (key: string): Promise<SharedCollection | null> => {
  if (!z.uuid().safeParse(key).success) return null;
  const [row] = await call("shared_collection", { p_key: key });
  return row ? { key, name: row.name, count: row.item_count, cover: row.cover } : null;
});

export async function getSharedProducts(key: string, count: number): Promise<Page<ProductSummary>> {
  const [locale, rows] = await Promise.all([getLocale(), call("shared_products", { p_key: key, p_limit: count + 1 })]);
  return toPage(rows, count, (row) => toProduct(row, locale));
}

/** Something the owner added by link, in their words. LAMMA has checked none of it. */
export type Find = {
  id: string;
  title: string;
  photo: string | null;
  /** No slug when it is only a name the owner typed. */
  brand: { slug: string | null; name: string } | null;
  url: string;
  store: string;
};

export async function getSharedFinds(key: string, count: number): Promise<Page<Find>> {
  const [locale, rows] = await Promise.all([getLocale(), call("shared_finds", { p_key: key, p_limit: count + 1 })]);
  return toPage(rows, count, (row) => toFind(key, row, locale));
}

type FindRow = Awaited<ReturnType<typeof call<"shared_finds">>>[number];

const toFind = (key: string, row: FindRow, locale: Locale): Find => ({
  id: row.product_id,
  title: row.title,
  photo: row.has_photo ? `shared-${key}-${row.product_id}` : null,
  brand: row.brand_name ? { slug: row.brand_slug, name: localName({ name: row.brand_name, name_ar: row.brand_name_ar }, locale) } : null,
  url: row.url,
  store: siteDomain(new URL(row.url)),
});
