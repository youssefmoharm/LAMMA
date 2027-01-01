import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import type { ProductSummary } from "@/features/catalogue";
import { Link } from "@/i18n/navigation";
import { productPath } from "@/lib/paths";
import { brandLink, CardFrame, coveringLink, titleStyles } from "./card-frame";
import { PriceTag } from "./price";
import { SaveButton } from "./save-button";
import type { CardSize } from "./spreads";

type Props = {
  product: ProductSummary;
  size?: CardSize;
  eager?: boolean;
  action?: ReactNode;
};

export function ProductCard({ product, size = "small", eager = false, action }: Props) {
  const t = useTranslations("products");
  const state = !product.isListed ? t("unlisted") : product.availability === "out_of_stock" ? t("outOfStock") : null;
  return (
    <CardFrame
      size={size}
      photo={product.photo}
      eager={eager}
      dimmed={state !== null}
      badge={state ?? (product.isNew ? t("new") : null)}
      corner={<SaveButton product={product} />}
    >
      {product.brand && (product.brand.slug ? (
        <Link href={`/brand/${product.brand.slug}`} className={`${brandLink} ${size === "cover" ? "" : "text-sm"}`}><bdi>{product.brand.name}</bdi></Link>
      ) : (
        <p className="truncate py-0.5 text-sm font-semibold leading-6"><bdi>{product.brand.name}</bdi></p>
      ))}
      <h3 className={`[overflow-wrap:anywhere] ${titleStyles[size]}`}>
        <Link href={productPath(product)} className={coveringLink}><bdi>{product.title}</bdi></Link>
      </h3>
      <div className={size === "cover" ? "mt-3 text-lg" : "mt-1"}><PriceTag price={product.price} /></div>
      {product.merchant !== product.brand?.name && (
        <p className="truncate text-sm text-text-muted">{t.rich("from", { store: () => <bdi>{product.merchant}</bdi> })}</p>
      )}
      {action && <div className="relative z-10 mt-1">{action}</div>}
    </CardFrame>
  );
}
