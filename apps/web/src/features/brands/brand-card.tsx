import { useTranslations } from "next-intl";
import { ProductImage } from "@/features/products/product-image";
import type { BrandSummary } from "@/features/catalogue";
import { Link } from "@/i18n/navigation";
import { BrandLogo } from "./brand-logo";
import { FollowButton } from "./follow-button";

function BrandCard({ brand }: { brand: BrandSummary }) {
  const t = useTranslations("brands");
  const facts = [
    brand.isEgyptian && t("egyptian"),
    brand.productCount > 0 && t("productCount", { count: brand.productCount }),
  ].filter(Boolean);
  return (
    <article className="group relative">
      {/* The brand's three latest products. An empty strip keeps rows level. */}
      <div aria-hidden="true" className="grid aspect-12/5 grid-cols-3 gap-0.5 overflow-hidden rounded-sm bg-surface-muted">
        {brand.covers.map((photo) => (
          <div key={photo} className="min-h-0 min-w-0 overflow-hidden"><ProductImage photo={photo} sizes="(min-width: 64rem) 12vw, 33vw" compact /></div>
        ))}
      </div>
      <div className="flex items-center gap-3 pt-3">
        <BrandLogo brand={brand} className="size-12 text-lg" />
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-semibold leading-snug">
            <Link href={`/brand/${brand.slug}`} className="after:absolute after:inset-0 after:rounded-sm focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-4 focus-visible:after:outline-brand">
              <bdi>{brand.name}</bdi>
            </Link>
          </h3>
          {facts.length > 0 && <p className="text-sm leading-snug text-text-muted">{facts.join(" · ")}</p>}
        </div>
        <div className="relative z-10"><FollowButton brand={brand} /></div>
      </div>
    </article>
  );
}

export function BrandGrid({ brands }: { brands: BrandSummary[] }) {
  return (
    <ul className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
      {brands.map((brand) => <li key={brand.id} className="min-w-0"><BrandCard brand={brand} /></li>)}
    </ul>
  );
}
