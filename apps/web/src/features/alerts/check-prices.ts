import "server-only";
import { setTimeout as pause } from "node:timers/promises";
import { callAsKeeper } from "@/lib/database";
import { isPlausible, readCurrentOffer } from "@/lib/stores/current-offer";

// Polite before fast: one page at a time from each store, with a rest between
// them, and a store that refuses is left alone until tomorrow.
const restBetweenPages = 2_000;
const storesAtOnce = 6;
const mostProducts = 600;
/** What one store can fit in a run, given the rest between its pages. */
const mostPerStore = 80;

type Due = { id: string; url: string; price: number | null; currency_code: string | null };
export type CheckResult = { read: number; failed: number; told: number };

/** Reads products of one store until they are done, time is up, or the store says no. */
async function checkStore(store: string, products: Due[], deadline: number, result: CheckResult): Promise<void> {
  for (const [index, { id, url, price, currency_code: currency }] of products.entries()) {
    if (index > 0) await pause(restBetweenPages);
    if (Date.now() > deadline) return;
    const offer = await readCurrentOffer(url, "en");
    if ("failure" in offer) {
      result.failed += 1;
      await callAsKeeper("keeper_price_failed", { p_product: id, p_reason: offer.failure });
      if (offer.failure === "blocked" || offer.failure === "unreachable") {
        console.warn("Store left alone for today", { store, reason: offer.failure });
        return;
      }
      continue;
    }
    // Another country's currency, or a misprint. The known price stays until a person or a later visit says otherwise.
    if (!isPlausible({ price, currency }, offer)) {
      result.failed += 1;
      await callAsKeeper("keeper_price_failed", { p_product: id, p_reason: "implausible" });
      continue;
    }
    const told = await callAsKeeper("keeper_record_price", {
      p_product: id, p_price: offer.price, p_original: offer.original, p_currency: offer.currency, p_availability: offer.availability,
    });
    result.read += 1;
    result.told += told;
  }
}

/** Reads the prices that are due, and tells whoever saved something that got cheaper. */
export async function checkPrices(deadline: number): Promise<CheckResult> {
  const due = await callAsKeeper("keeper_take_products", { p_limit: mostProducts, p_per_store: mostPerStore });
  const stores = [...Map.groupBy(due, (product) => product.store)];
  const result: CheckResult = { read: 0, failed: 0, told: 0 };
  const worker = async () => {
    for (let next = stores.shift(); next; next = stores.shift()) {
      const [store, products] = next;
      // One store in trouble must not cost the others their turn.
      await checkStore(store, products, deadline, result).catch((error: unknown) => console.error("Prices not checked", { store }, (error as Error).stack));
    }
  };
  await Promise.all(Array.from({ length: storesAtOnce }, worker));
  return result;
}
