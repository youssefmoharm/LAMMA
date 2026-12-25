import { useLocale, useTranslations } from "next-intl";
import { formatDate, formatPrice } from "@/lib/format";
import type { Price } from "@/features/catalogue";

/** Never states an old price as today's, and never shows a missing one as zero. */
export function PriceTag({ price, size = "card" }: { price: Price | null; size?: "card" | "page" }) {
  const t = useTranslations("products");
  const locale = useLocale();
  const large = size === "page";
  if (!price) return <p className={large ? "text-lg text-text-muted" : "text-sm text-text-muted"}>{t("noPrice")}</p>;
  return (
    <div>
      <p className={`flex flex-wrap items-baseline gap-x-2.5 ${large ? "text-2xl" : ""}`}>
        <span className={`font-semibold tabular-nums ${price.stale ? "text-text-muted" : ""}`}>
          {price.original !== null && !price.stale && <span className="sr-only">{t("priceNow")} </span>}
          <bdi>{formatPrice(price.amount, price.currency, locale)}</bdi>
        </span>
        {price.original !== null && !price.stale && (
          <span className={`text-text-muted tabular-nums ${large ? "text-lg" : "text-sm"}`}>
            <span className="sr-only">{t("priceBefore")} </span>
            <s><bdi>{formatPrice(price.original, price.currency, locale)}</bdi></s>
          </span>
        )}
      </p>
      {(large || price.stale || price.personal) && (
        <p className="text-sm text-text-muted">
          {t(price.personal ? "priceAdded" : price.stale ? "priceStale" : "priceChecked", { date: formatDate(price.checkedAt, locale) })}
        </p>
      )}
    </div>
  );
}
