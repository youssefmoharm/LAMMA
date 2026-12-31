import "server-only";
import type { Locale } from "@lamma/core/locales";
import { unstable_cache } from "next/cache";
import { FetchFailure } from "@/lib/links/safe-fetch";
import { findCatalogue, readCatalogue, type Ask, type StorePage } from "./catalogue";

// What stores answered, shared by everybody and kept for a short while.
//
// The time is part of each key, because the cache would otherwise hand out an
// expired answer once more while it fetches the next. A failure is remembered
// too, so that a store in trouble is left alone for a while.
const minutes = (length: number) => Math.floor(Date.now() / (length * 60_000));

/** `host` is null when the site publishes no catalogue. */
export type Found = { host: string | null } | "failed";
const failed = (what: string, site: string) => (error: unknown) => {
  if (!(error instanceof FetchFailure)) throw error;
  console.error(what, { site, reason: error.reason });
  return "failed" as const;
};
const cachedHost = (origin: string, length: number): Promise<Found> =>
  unstable_cache(
    async () => findCatalogue(new URL(origin)).then((host) => ({ host }), failed("Store not reached", origin)),
    ["store-host", origin, String(length), String(minutes(length))], { revalidate: length * 60 },
  )();

/** The host that answers for the catalogue of the site this address is on. */
export async function catalogueHost(site: string): Promise<Found> {
  const origin = new URL(site).origin.replace(/^http:/, "https:");
  const found = await cachedHost(origin, 60);
  // Down a moment ago is worth asking again sooner than "has no catalogue".
  return found === "failed" ? cachedHost(origin, 10) : found;
}

/** Ten minutes is as long as Shopify lets an app keep a price. */
export const cataloguePage = (host: string, ask: Ask, locale: Locale, cursor: string | null): Promise<(StorePage & { readAt: number }) | "failed"> =>
  unstable_cache(
    async () => readCatalogue(host, ask, locale, cursor).then((page) => ({ ...page, readAt: Date.now() }), failed("Catalogue not read", host)),
    ["store-page", host, JSON.stringify([ask.query, ask.min ?? null, ask.max ?? null]), locale, cursor ?? "", String(minutes(10))], { revalidate: 600 },
  )();
