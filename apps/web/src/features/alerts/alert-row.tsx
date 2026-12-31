import { useLocale, useTranslations } from "next-intl";
import { ProductImage } from "@/features/products/product-image";
import { Link } from "@/i18n/navigation";
import { formatDate, formatPercent, formatPrice } from "@/lib/format";
import type { PriceAlert } from "./data";

export function AlertRow({ alert }: { alert: PriceAlert }) {
  const t = useTranslations("alerts");
  const tProducts = useTranslations("products");
  const locale = useLocale();
  const price = (amount: number) => formatPrice(amount, alert.currency, locale);
  return (
    <article className="relative grid grid-cols-[5.5rem_1fr] gap-4 py-5 sm:grid-cols-[7rem_1fr_auto] sm:gap-7">
      <div className="aspect-4/5 overflow-hidden rounded-sm bg-surface-muted">
        <ProductImage photo={alert.photo} sizes="7rem" compact />
      </div>
      <div className="min-w-0 self-center">
        <p className="flex items-center gap-2 text-sm font-semibold">
          <bdi className="truncate">{alert.from}</bdi>
          {alert.isNew && <span className="shrink-0 bg-accent px-1.5 text-xs leading-5 text-brand">{t("new")}</span>}
        </p>
        <h2 className="mt-0.5 line-clamp-2 leading-snug [overflow-wrap:anywhere]">
          <Link href={alert.path} className="after:absolute after:inset-0 after:rounded-sm focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-brand">
            <bdi>{alert.title}</bdi>
          </Link>
        </h2>
        <p className="mt-2 flex flex-wrap items-baseline gap-x-2.5">
          <span className="text-lg font-semibold tabular-nums"><span className="sr-only">{tProducts("priceNow")} </span><bdi>{price(alert.now)}</bdi></span>
          <span className="text-sm text-text-muted tabular-nums"><span className="sr-only">{tProducts("priceBefore")} </span><s><bdi>{price(alert.before)}</bdi></s></span>
        </p>
        <p className="mt-1 text-sm text-text-muted">{t("read", { date: formatDate(alert.readAt, locale) })}</p>
        {alert.later !== null && <p className="mt-1 text-sm font-medium">{t("later", { price: `\u2068${price(alert.later)}\u2069` })}</p>}
      </div>
      <p className="font-semibold text-brand max-sm:col-start-2 max-sm:-mt-3 sm:self-center">
        {t("dropped", { percent: `\u2068${formatPercent(1 - alert.now / alert.before, locale)}\u2069` })}
      </p>
    </article>
  );
}
