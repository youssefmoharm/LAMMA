import { ArrowUpRight, BadgeCheck } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import type { BrandDetails, Category } from "@/features/catalogue";
import { ProductImage } from "@/features/products/product-image";
import { ShareButton } from "@/features/share/share-button";
import { Link } from "@/i18n/navigation";
import { BrandLogo } from "./brand-logo";
import { FollowButton } from "./follow-button";

/** Photos of the brand's own products. The first stands in front. */
export function HeroPhotos({ photos }: { photos: string[] }) {
  if (!photos.length) return null;
  return (
    <div aria-hidden="true" className="flex items-end gap-3 md:justify-end lg:gap-6">
      {photos.slice(0, 2).map((photo, index) => (
        <div key={photo} className={`aspect-4/5 min-w-0 overflow-hidden rounded-sm only:max-w-3/5 md:only:max-w-none ${index === 0 ? "flex-3" : "flex-2"}`}>
          <ProductImage photo={photo} sizes={index === 0 ? "(min-width: 48rem) 28vw, 60vw" : "(min-width: 48rem) 19vw, 40vw"} eager compact />
        </div>
      ))}
    </div>
  );
}

/** Keeps the photos' place while a store answers. */
export const HeroPhotosSkeleton = () => (
  <div aria-hidden="true" className="flex animate-pulse items-end gap-3 lg:gap-6">
    <div className="aspect-4/5 flex-3 rounded-sm bg-brand-hover" />
    <div className="aspect-4/5 flex-2 rounded-sm bg-brand-hover" />
  </div>
);

/** The brand in its own words. States only what LAMMA knows. */
export function BrandHero({ brand, categories, children }: {
  brand: BrandDetails;
  /** What it is known for, each leading to more of the same in Discover. */
  categories: Category[];
  /** Its photos. */
  children?: ReactNode;
}) {
  const t = useTranslations("brandPage");
  const locale = useLocale();
  return (
    <header className="on-dark bg-brand py-10 text-on-brand sm:py-14">
      <div className="page flex flex-wrap items-end gap-x-6 gap-y-10 md:flex-nowrap lg:gap-x-16">
        <div className="min-w-0 basis-full md:flex-7">
          <BrandLogo brand={brand} className="size-20 text-3xl sm:size-24 sm:text-4xl" />
          <h1 className="display mt-6 text-display [overflow-wrap:anywhere]"><bdi>{brand.name}</bdi></h1>
          <p className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-on-brand/80">
            {brand.isEgyptian && <span>{t("egyptian")}</span>}
            {brand.isVerified ? (
              <span className="inline-flex items-center gap-1.5"><BadgeCheck className="size-4 text-accent" aria-hidden="true" />{t("verified")}</span>
            ) : (
              <span>{t("unverified")}</span>
            )}
            {brand.websiteUrl && (
              <a
                href={brand.websiteUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={t("website", { brand: brand.name })}
                className="inline-flex min-h-11 items-center gap-0.5 underline decoration-on-brand/40 decoration-2 underline-offset-4 hover:text-on-brand hover:decoration-accent"
              >
                <bdi dir="ltr">{new URL(brand.websiteUrl).hostname.replace(/^www\./, "")}</bdi>
                <ArrowUpRight className="size-4 rtl:-scale-x-100" aria-hidden="true" />
              </a>
            )}
          </p>
          {brand.description && (
            <p lang={brand.description.lang} dir="auto" className="mt-4 max-w-xl text-lg whitespace-pre-line">{brand.description.text}</p>
          )}
          {categories.length > 0 && (
            <ul aria-label={t("categories")} className="mt-3 flex flex-wrap gap-x-5">
              {categories.map((category) => (
                <li key={category.id}>
                  <Link href={{ pathname: "/discover", query: { category: category.slug } }} className="inline-flex min-h-11 items-center font-semibold hover:underline hover:decoration-accent hover:decoration-2 hover:underline-offset-4">
                    {category.name}
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-7 flex flex-wrap gap-3">
            <FollowButton brand={brand} onDark />
            {brand.isPublic && <ShareButton link={`/${locale}/brand/${brand.slug}`} title={brand.name} onDark />}
          </div>
        </div>
        <div className="min-w-0 basis-full empty:hidden md:flex-5">{children}</div>
      </div>
    </header>
  );
}
