import { useTranslations } from "next-intl";
import type { BrandSummary } from "@/features/catalogue";
import { ProductImage } from "@/features/products/product-image";
import { Link } from "@/i18n/navigation";
import { BrandLogo } from "./brand-logo";
import { FollowButton } from "./follow-button";

const underlined = "underline decoration-on-brand/40 decoration-2 underline-offset-[6px] hover:decoration-accent";

function useFacts() {
  const t = useTranslations("brands");
  return (brand: BrandSummary) =>
    [brand.isEgyptian && t("egyptian"), brand.productCount > 0 && t("productCount", { count: brand.productCount })].filter(Boolean).join(" · ");
}

/** A band across the page that puts one brand forward, with others to follow below it. */
export function BrandFeature({ title, brands }: { title: string; brands: BrandSummary[] }) {
  const t = useTranslations("home");
  const facts = useFacts();
  const lead = brands.find((brand) => brand.covers.length > 0) ?? brands[0];
  if (!lead) return null;
  const others = brands.filter((brand) => brand !== lead);
  return (
    <section className="on-dark bg-brand py-12 text-on-brand sm:py-16">
      <div className="page">
        <div className="mb-8 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <h2 className="text-lg font-semibold">{title}</h2>
          <Link href="/discover/brands" className={`inline-flex min-h-11 items-center font-semibold ${underlined}`}>{t("allBrands")}</Link>
        </div>
        <div className="grid gap-x-6 gap-y-8 md:grid-cols-12 md:items-end">
          {lead.covers.length > 0 && (
            <div aria-hidden="true" className="flex gap-3 md:order-last md:col-span-7 lg:gap-6">
              {lead.covers.map((photo, index) => (
                <div key={photo} className={`aspect-4/5 min-w-0 overflow-hidden rounded-sm ${index === 0 ? "flex-2" : "flex-1 self-end"}`}>
                  <ProductImage photo={photo} sizes={index === 0 ? "(min-width: 48rem) 28vw, 50vw" : "(min-width: 48rem) 14vw, 25vw"} compact />
                </div>
              ))}
            </div>
          )}
          <div className={lead.covers.length > 0 ? "min-w-0 md:col-span-5" : "min-w-0 md:col-span-12"}>
            <h3 className="display text-display [overflow-wrap:anywhere]">
              <Link href={`/brand/${lead.slug}`} className="hover:underline hover:decoration-accent hover:decoration-4 hover:underline-offset-8"><bdi>{lead.name}</bdi></Link>
            </h3>
            {facts(lead) && <p className="mt-3 text-on-brand/80">{facts(lead)}</p>}
            <div className="mt-6"><FollowButton brand={lead} onDark /></div>
          </div>
        </div>
        {others.length > 0 && (
          <ul className="mt-12 grid border-t border-on-brand/25 md:grid-cols-2 md:gap-x-6">
            {others.map((brand) => (
              <li key={brand.id} className="flex min-w-0 items-center gap-4 border-b border-on-brand/25 py-4">
                <BrandLogo brand={brand} className="size-12 text-lg" />
                <div className="min-w-0 flex-1">
                  <h3 className="truncate text-lg font-semibold leading-snug"><Link href={`/brand/${brand.slug}`} className="inline-block py-1 hover:underline hover:underline-offset-4"><bdi>{brand.name}</bdi></Link></h3>
                  {facts(brand) && <p className="text-sm text-on-brand/80">{facts(brand)}</p>}
                </div>
                <FollowButton brand={brand} onDark />
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
