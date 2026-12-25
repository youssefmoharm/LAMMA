import { ArrowUpRight } from "lucide-react";
import { useTranslations } from "next-intl";
import type { Brand } from "@/features/catalogue";
import { FollowButton } from "./follow-button";

/** Neutral stand-in until a brand supplies its own logo. Never an invented mark. */
export function BrandInitial({ name, className = "size-14 text-xl" }: { name: string; className?: string }) {
  return (
    <span aria-hidden="true" className={`grid shrink-0 place-items-center rounded-sm bg-surface-muted font-display font-semibold text-brand ${className}`}>
      {[...name][0]}
    </span>
  );
}

export function BrandList({ brands, followed }: { brands: Brand[]; followed: Set<string> }) {
  const t = useTranslations("brands");
  return (
    <ul className="grid grid-cols-1 border-t border-line lg:grid-cols-2 lg:gap-x-14">
      {brands.map((brand) => (
        <li key={brand.id} className="flex items-center gap-4 border-b border-line py-4">
          <BrandInitial name={brand.name} />
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-lg font-semibold leading-snug"><bdi>{brand.name}</bdi></h2>
            <p className="flex flex-wrap items-center gap-x-3 text-sm text-text-muted">
              {brand.isEgyptian && <span>{t("egyptian")}</span>}
              {brand.websiteUrl && (
                <a
                  href={brand.websiteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={t("website", { brand: brand.name })}
                  className="inline-flex min-h-6 items-center gap-0.5 underline decoration-line underline-offset-4 hover:text-text"
                >
                  <bdi dir="ltr">{new URL(brand.websiteUrl).hostname.replace(/^www\./, "")}</bdi>
                  <ArrowUpRight className="size-3.5 rtl:-scale-x-100" aria-hidden="true" />
                </a>
              )}
            </p>
          </div>
          <FollowButton brandId={brand.id} brandName={brand.name} following={followed.has(brand.id)} />
        </li>
      ))}
    </ul>
  );
}
