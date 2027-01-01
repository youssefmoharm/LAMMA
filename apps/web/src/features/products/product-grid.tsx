import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import type { ProductSummary } from "@/features/catalogue";
import { ProductCard } from "./product-card";

export const grid = "grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 md:grid-cols-3 lg:grid-cols-4 lg:gap-x-6 lg:gap-y-10";

type Props = {
  products: ProductSummary[];
  /** First grid on the page: its top row loads at once. */
  first?: boolean;
  action?: (product: ProductSummary) => ReactNode;
};

export function ProductGrid({ products, first = false, action }: Props) {
  return (
    <ul className={grid}>
      {products.map((product, index) => (
        <li key={product.id} className="min-w-0">
          <ProductCard product={product} eager={first && index < 4} action={action?.(product)} />
        </li>
      ))}
    </ul>
  );
}

function CardSkeleton() {
  return (
    <div>
      <div className="aspect-4/5 rounded-sm bg-surface-muted" />
      <div className="mt-3 h-4 w-20 rounded-sm bg-surface-muted" />
      <div className="mt-2 h-4 w-4/5 rounded-sm bg-surface-muted" />
      <div className="mt-2 h-4 w-24 rounded-sm bg-surface-muted" />
    </div>
  );
}

/** The cards alone, for a list that arrives after the page around it. */
export function CardsSkeleton() {
  const t = useTranslations("common");
  return (
    <div role="status" className="animate-pulse">
      <span className="sr-only">{t("loading")}</span>
      <div className={grid}>{Array.from({ length: 8 }, (_, index) => <CardSkeleton key={index} />)}</div>
    </div>
  );
}

export function ProductGridSkeleton() {
  const t = useTranslations("common");
  return (
    <div role="status" className="page animate-pulse pt-10 sm:pt-16">
      <span className="sr-only">{t("loading")}</span>
      <div className="h-12 w-56 rounded-sm bg-surface-muted sm:h-16 sm:w-80" />
      <div className="mt-4 mb-10 h-5 w-64 max-w-full rounded-sm bg-surface-muted" />
      <div className={grid}>{Array.from({ length: 8 }, (_, index) => <CardSkeleton key={index} />)}</div>
    </div>
  );
}

/** A page that opens with a cover, as Home and a brand do. */
export function CoverSkeleton() {
  const t = useTranslations("common");
  return (
    <div role="status" className="animate-pulse">
      <span className="sr-only">{t("loading")}</span>
      <div className="grid gap-y-8 md:grid-cols-2 md:grid-rows-[1fr_auto] md:gap-x-5 lg:gap-x-6">
        <div className="bleed aspect-4/5 bg-surface-muted md:row-span-2 md:mx-0 md:rounded-sm" />
        <div>
          <div className="h-4 w-24 rounded-sm bg-surface-muted" />
          <div className="mt-3 h-10 w-4/5 rounded-sm bg-surface-muted" />
        </div>
        <div className="grid grid-cols-2 gap-x-3 sm:gap-x-5 lg:gap-x-6"><CardSkeleton /><CardSkeleton /></div>
      </div>
    </div>
  );
}
