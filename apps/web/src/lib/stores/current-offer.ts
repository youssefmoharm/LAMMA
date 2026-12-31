import "server-only";
import type { Locale } from "@lamma/core/locales";
import type { Availability } from "@lamma/database/types";
import { isFrontPage } from "@/lib/links/sites";
import { readPage } from "@/lib/links/read-page";
import { FetchFailure, type FailureReason } from "@/lib/links/safe-fetch";
import { catalogueHost } from "./cached";
import { findByLink } from "./catalogue";

export type Offer = {
  /** Null when the store names no price, or sizes and colours differ in price. */
  price: number | null;
  /** Before a discount, when the store says so. */
  original: number | null;
  currency: string | null;
  availability: Availability;
};

/**
 * What a store says about one of its products right now. Asks the store's own
 * catalogue when it has one, and otherwise reads the product's page. It keeps
 * nothing and needs no visitor, so a scheduled job can use it too. Recording
 * the answer is up to `private.record_reading`.
 */
export async function readCurrentOffer(productUrl: string, locale: Locale): Promise<Offer | { failure: FailureReason }> {
  try {
    const link = new URL(productUrl);
    link.protocol = "https:";
    const found = await catalogueHost(link.origin);
    const listed = found !== "failed" && found.host ? await findByLink(found.host, link, locale).catch(refusedOnly) : null;
    if (listed) {
      const price = listed.price?.from ? null : listed.price;
      return {
        price: price?.amount ?? null, original: price?.original ?? null, currency: price?.currency ?? null,
        availability: listed.inStock ? "in_stock" : "out_of_stock",
      };
    }
    const { url, found: page } = await readPage(link);
    // A shop often answers for a product it dropped by sending people to its front page.
    if (isFrontPage(url) && !isFrontPage(link)) return { failure: "not_found" };
    return { price: page.price, original: null, currency: page.price === null ? null : page.currency, availability: page.availability };
  } catch (error) {
    if (error instanceof FetchFailure) return { failure: error.reason };
    throw error;
  }
}

/** A store that refuses is not asked a second way. Anything else is worth a look at the page itself. */
function refusedOnly(error: unknown): null {
  if (error instanceof FetchFailure && error.reason !== "blocked" && error.reason !== "robots") return null;
  throw error;
}

/**
 * Whether a new price is close enough to the last one to be believed without a
 * person looking: the same currency, and between a third and three times it.
 */
export function isPlausible(before: { price: number | null; currency: string | null }, offer: Pick<Offer, "price" | "currency">): boolean {
  if (before.price === null || offer.price === null) return true;
  return before.currency === offer.currency && offer.price >= before.price / 3 && offer.price <= before.price * 3;
}
