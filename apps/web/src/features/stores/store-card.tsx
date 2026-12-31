import { ArrowUpRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { brandLink, CardFrame, coveringLink, titleStyles } from "@/features/products/card-frame";
import { PriceTag } from "@/features/products/price";
import type { CardSize } from "@/features/products/spreads";
import { Link } from "@/i18n/navigation";
import type { StoreItem } from "./data";
import { StoreSaveButton } from "./store-save-button";

/** A product as its own store lists it right now. The card opens the store. */
export function StoreCard({ item, size = "small", eager = false }: { item: StoreItem; size?: CardSize; eager?: boolean }) {
  const t = useTranslations("stores");
  const price = item.price && { ...item.price, checkedAt: new Date(item.checkedAt), personal: false, stale: false };
  return (
    <CardFrame
      size={size}
      photo={item.photo}
      eager={eager}
      corner={<StoreSaveButton brandId={item.store.id} storeId={item.id} title={item.title} savedId={item.savedId} />}
    >
      {item.store.slug ? (
        <Link href={`/brand/${item.store.slug}`} className={`${brandLink} ${size === "cover" ? "" : "text-sm"}`}><bdi>{item.store.name}</bdi></Link>
      ) : (
        <p className="truncate py-0.5 text-sm font-semibold leading-6"><bdi>{item.store.name}</bdi></p>
      )}
      <h3 className={`[overflow-wrap:anywhere] ${titleStyles[size]}`}>
        <a href={item.url} target="_blank" rel="noopener noreferrer" className={coveringLink}>
          <bdi>{item.title}</bdi>
          <span className="sr-only"> {t("opensStore", { brand: item.store.name })}</span>
        </a>
      </h3>
      <div className={`flex flex-wrap items-baseline justify-between gap-x-2 ${size === "cover" ? "mt-3 text-lg md:justify-start md:gap-x-4" : "mt-1"}`}>
        <div className="flex items-baseline gap-1.5">
          {price?.from && <span className="text-sm text-text-muted">{t("priceFrom")}</span>}
          <PriceTag price={price} />
        </div>
        <ArrowUpRight className="size-4 self-center text-text-muted rtl:-scale-x-100" aria-hidden="true" />
      </div>
    </CardFrame>
  );
}
