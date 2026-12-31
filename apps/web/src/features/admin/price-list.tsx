"use client";

import type { Locale } from "@lamma/core/locales";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/button";
import { Link } from "@/i18n/navigation";
import { formatPrice } from "@/lib/format";
import { archiveProduct, checkPrice, type PriceCheck } from "./actions";

export type OldPrice = { id: string; name: string; brand: string | null; url: string; price: string; checked: string };
type Result = PriceCheck | { outcome: "checking" | "archived" };

/** Old prices, read again from their stores one after the other. Each says what came of it, and stays until the page is refreshed. */
export function PriceList({ products }: { products: OldPrice[] }) {
  const t = useTranslations("admin");
  const locale = useLocale() as Locale;
  const [results, setResults] = useState<Record<string, Result>>({});
  const [busy, setBusy] = useState(false);
  const note = (id: string, result: Result) => setResults((all) => ({ ...all, [id]: result }));

  async function check(ids: string[], agreed: number | null = null) {
    if (busy) return;
    setBusy(true);
    for (const id of ids) {
      note(id, { outcome: "checking" });
      note(id, await checkPrice(id, agreed).catch(() => ({ outcome: "failed", reason: "generic" }) as const));
    }
    setBusy(false);
  }
  async function archive(id: string) {
    note(id, (await archiveProduct(id).catch(() => false)) ? { outcome: "archived" } : { outcome: "failed", reason: "generic" });
  }
  const say = (result: Result): string => {
    switch (result.outcome) {
      case "checking": return t("checking");
      case "archived": return t("archivedNow");
      case "same": return t("priceSame");
      case "noPrice": return t("priceNone");
      case "changed": return t("priceChanged", { price: formatPrice(result.now.amount, result.now.currency, locale) });
      case "odd": return t("priceOdd", { price: formatPrice(result.now.amount, result.now.currency, locale) });
      case "failed": return t("priceFailed", { reason: result.reason === "generic" ? t("tryAgain") : t(`gap.${result.reason}`) });
    }
  };
  const waiting = products.filter(({ id }) => !results[id] || results[id].outcome === "failed").map(({ id }) => id);

  return (
    <>
      <Button variant="secondary" aria-disabled={busy || waiting.length === 0} onClick={() => check(waiting)} className="mb-5">{t("checkAll")}</Button>
      <ul className="divide-y divide-line border-y border-line">
        {products.map(({ id, name, brand, url, price, checked }) => {
          const result = results[id];
          return (
            <li key={id} className="flex flex-wrap items-center justify-between gap-x-8 gap-y-2 py-4">
              <div className="min-w-0 flex-1 basis-72">
                <p className="font-semibold [overflow-wrap:anywhere]"><bdi>{name}</bdi></p>
                <p className="text-[0.9375rem] text-text-muted">{brand && <><bdi>{brand}</bdi> · </>}<bdi>{price}</bdi> · {checked}</p>
                <p role="status" className="text-[0.9375rem] font-medium">{result && say(result)}</p>
              </div>
              <div className="flex flex-wrap items-center gap-x-6">
                <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">{t("openStore")}</a>
                <Link href={`/admin/products/${id}`} aria-label={`${t("edit")}: ${name}`} className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">{t("edit")}</Link>
                {result?.outcome === "failed" && result.reason === "not_found" && <Button variant="danger" onClick={() => archive(id)}>{t("archive")}</Button>}
                {result?.outcome === "odd" && <Button variant="secondary" aria-disabled={busy} onClick={() => check([id], result.now.amount)}>{t("acceptPrice")}</Button>}
                {(!result || result.outcome === "failed") && <Button variant="quiet" aria-disabled={busy} aria-label={t("checkLabel", { name })} onClick={() => check([id])}>{t("checkPrice")}</Button>}
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
