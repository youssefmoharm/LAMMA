import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import type { ProductSummary } from "@/features/catalogue";
import { Link } from "@/i18n/navigation";
import { productPath } from "@/lib/paths";
import { PriceTag } from "./price";
import { ProductImage } from "./product-image";
import { SaveButton } from "./save-button";

type Props = {
  product: ProductSummary;
  /** Twice the size, to open a grid. */
  lead?: boolean;
  eager?: boolean;
  action?: ReactNode;
};

export function ProductCard({ product, lead = false, eager = false, action }: Props) {
  const t = useTranslations("products");
  const state = !product.isListed ? t("unlisted") : product.availability === "out_of_stock" ? t("outOfStock") : null;
  return (
    // The title's link covers the whole card. Anything else that can be
    // pressed sits above it.
    <article className={`group relative flex h-full flex-col ${lead ? "md:min-h-0" : ""}`}>
      <div className={`relative aspect-4/5 overflow-hidden rounded-sm bg-surface-muted ${lead ? "md:aspect-auto md:min-h-0 md:flex-1" : ""}`}>
        <div className={`size-full transition-transform duration-300 group-hover:scale-[1.02] ${lead ? "md:absolute md:inset-0" : ""}`}>
          <ProductImage photo={product.photo} sizes={lead ? "(min-width: 64rem) 50vw, 100vw" : undefined} eager={eager} dimmed={state !== null} />
        </div>
        {(state ?? product.isNew) && (
          <p className="absolute start-0 bottom-0 bg-background px-2.5 py-1 text-xs font-semibold">{state ?? t("new")}</p>
        )}
      </div>
      <div className="absolute end-2 top-2 z-10"><SaveButton product={product} /></div>
      <div className="pt-3">
        {product.brand && !product.brand.slug && <p className="truncate py-0.5 text-sm font-semibold"><bdi>{product.brand.name}</bdi></p>}
        {product.brand?.slug && (
          <Link href={`/brand/${product.brand.slug}`} className="relative z-10 inline-block max-w-full truncate py-0.5 text-sm font-semibold text-brand hover:underline hover:underline-offset-4">
            <bdi>{product.brand.name}</bdi>
          </Link>
        )}
        <h3 className={`leading-snug [overflow-wrap:anywhere] ${lead ? "text-lg" : "line-clamp-2 text-[0.9375rem]"}`}>
          <Link href={productPath(product)} className="after:absolute after:inset-0 after:rounded-sm focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-4 focus-visible:after:outline-brand">
            <bdi>{product.title}</bdi>
          </Link>
        </h3>
        <div className="mt-1"><PriceTag price={product.price} /></div>
        {product.merchant !== product.brand?.name && (
          <p className="truncate text-sm text-text-muted">{t.rich("from", { store: () => <bdi>{product.merchant}</bdi> })}</p>
        )}
        {action && <div className="relative z-10 mt-1">{action}</div>}
      </div>
    </article>
  );
}
