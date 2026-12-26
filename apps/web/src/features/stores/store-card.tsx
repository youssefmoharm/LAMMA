import { ArrowUpRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { PriceTag } from "@/features/products/price";
import { ProductImage } from "@/features/products/product-image";
import { Link } from "@/i18n/navigation";
import type { StoreItem } from "./data";
import { StoreSaveButton } from "./store-save-button";

/** A product as its own store lists it right now. The card opens the store. */
export function StoreCard({ item, eager = false }: { item: StoreItem; eager?: boolean }) {
  const t = useTranslations("stores");
  const price = item.price && { ...item.price, checkedAt: new Date(item.checkedAt), personal: false, stale: false };
  return (
    <article className="group relative flex h-full flex-col">
      <div className="relative aspect-4/5 overflow-hidden rounded-sm bg-surface-muted">
        <div className="size-full transition-transform duration-300 group-hover:scale-[1.02]">
          <ProductImage photo={item.photo} eager={eager} />
        </div>
      </div>
      <div className="absolute end-2 top-2 z-10">
        <StoreSaveButton brandId={item.store.id} storeId={item.id} title={item.title} savedId={item.savedId} />
      </div>
      <div className="pt-3">
        {item.store.slug ? (
          <Link href={`/brand/${item.store.slug}`} className="relative z-10 inline-block max-w-full truncate py-0.5 text-sm font-semibold text-brand hover:underline hover:underline-offset-4">
            <bdi>{item.store.name}</bdi>
          </Link>
        ) : (
          <p className="truncate py-0.5 text-sm font-semibold"><bdi>{item.store.name}</bdi></p>
        )}
        <h3 className="line-clamp-2 text-[0.9375rem] leading-snug [overflow-wrap:anywhere]">
          <a
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            className="after:absolute after:inset-0 after:rounded-sm focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-4 focus-visible:after:outline-brand"
          >
            <bdi>{item.title}</bdi>
            <span className="sr-only"> {t("opensStore", { brand: item.store.name })}</span>
          </a>
        </h3>
        <div className="mt-1 flex flex-wrap items-baseline justify-between gap-x-2">
          <div className="flex items-baseline gap-1.5">
            {price?.from && <span className="text-sm text-text-muted">{t("priceFrom")}</span>}
            <PriceTag price={price} />
          </div>
          <ArrowUpRight className="size-4 self-center text-text-muted rtl:-scale-x-100" aria-hidden="true" />
        </div>
      </div>
    </article>
  );
}
