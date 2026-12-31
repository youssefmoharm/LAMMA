import type { Locale } from "@lamma/core/locales";
import { ArrowUpRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { SubmitButton } from "@/components/submit-button";
import { ProductImage } from "@/features/products/product-image";
import { Link } from "@/i18n/navigation";
import { formatDate, formatPrice } from "@/lib/format";
import { reviewBrand, settlePair } from "./actions";
import { getCatalogueState, type Pair, type PairedProduct, type QueuedBrand } from "./review-data";

const bare = (url: string) => url.replace(/^https?:\/\/(?:www\.)?/, "").replace(/\/$/, "");
const siteLink = "inline-flex min-h-11 max-w-full items-center gap-0.5 font-semibold text-brand underline decoration-line decoration-2 underline-offset-[6px] hover:decoration-brand";

/** Asks the brand's site, so it arrives after the rest. */
async function CatalogueState({ website }: { website: string }) {
  const [t, state] = await Promise.all([getTranslations("admin"), getCatalogueState(website)]);
  return <p>{t(`catalogueState.${state}`)}</p>;
}

export function BrandQueue({ brands }: { brands: QueuedBrand[] }) {
  const t = useTranslations("admin");
  return (
    <ul className="divide-y divide-line border-y border-line">
      {brands.map((brand) => (
        <li key={brand.id} className="flex flex-wrap items-start justify-between gap-x-10 gap-y-3 py-6">
          <div className="min-w-0 flex-1 basis-80">
            <h3 className="text-lg font-semibold [overflow-wrap:anywhere]"><bdi>{brand.name}</bdi></h3>
            {brand.website_url && (
              <a href={brand.website_url} target="_blank" rel="noopener noreferrer" className={siteLink}>
                <bdi dir="ltr" className="truncate">{bare(brand.website_url)}</bdi>
                <ArrowUpRight className="size-4 shrink-0 rtl:-scale-x-100" aria-hidden="true" />
              </a>
            )}
            <div className="space-y-0.5 text-[0.9375rem] text-text-muted">
              <p>{[t(brand.is_public ? "shownToAll" : "followersOnly"), t("followers", { count: brand.followers }), t(brand.name_confirmed ? "nameFromSite" : "nameTyped")].join(" · ")}</p>
              {brand.website_url && <Suspense fallback={<p>{t("checking")}</p>}><CatalogueState website={brand.website_url} /></Suspense>}
              {brand.same_name.length > 0 && <p className="font-medium text-danger">{t("sameName", { sites: `\u2068${brand.same_name.join(", ")}\u2069` })}</p>}
              {brand.verification === "verified" && <p className="font-medium text-text">{t("badgeUnexplained")}</p>}
            </div>
          </div>
          <form action={reviewBrand} className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <input type="hidden" name="id" value={brand.id} />
            {brand.website_url && <SubmitButton name="decision" value="verified" aria-label={t("verifyLabel", { name: brand.name })}>{t("verifyBrand")}</SubmitButton>}
            <SubmitButton name="decision" value="held" variant="secondary" aria-label={t("holdLabel", { name: brand.name })}>{t("holdBrand")}</SubmitButton>
            <Link href={`/admin/brands/${brand.id}`} aria-label={`${t("edit")}: ${brand.name}`} className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">{t("edit")}</Link>
          </form>
        </li>
      ))}
    </ul>
  );
}

function PairSide({ product }: { product: PairedProduct }) {
  const t = useTranslations("admin");
  const locale = useLocale() as Locale;
  const name = product.title ?? bare(product.url);
  return (
    <div className="flex min-w-0 flex-col">
      <div className="aspect-4/5 max-w-44 overflow-hidden rounded-sm bg-surface-muted"><ProductImage photo={product.photo} sizes="11rem" compact /></div>
      <p className="mt-3 font-semibold [overflow-wrap:anywhere]"><bdi>{name}</bdi></p>
      <div className="text-[0.9375rem] text-text-muted">
        {product.brand && <p><bdi>{product.brand}</bdi></p>}
        {product.price && <p><bdi>{formatPrice(product.price.amount, product.price.currency, locale)}</bdi></p>}
        <p>{product.isPublished ? (product.checkedAt ? t("lastChecked", { date: formatDate(product.checkedAt, locale) }) : t("neverChecked")) : t("notReviewed")}</p>
      </div>
      <a href={product.url} target="_blank" rel="noopener noreferrer" className={siteLink}><bdi dir="ltr" className="truncate">{bare(product.url)}</bdi></a>
      {/* Only a published product can take the other one's place. */}
      {product.isPublished && <SubmitButton name="keep" value={product.id} variant="secondary" className="mt-auto self-start" aria-label={t("keepLabel", { name })}>{t("keepThis")}</SubmitButton>}
    </div>
  );
}

export function PairList({ pairs }: { pairs: Pair[] }) {
  const t = useTranslations("admin");
  return (
    <ul className="divide-y divide-line border-y border-line">
      {pairs.map(({ reason, products: [first, second] }) => (
        <li key={`${first.id} ${second.id}`} className="py-6">
          <form action={settlePair} className="max-w-2xl">
            <input type="hidden" name="first" value={first.id} />
            <input type="hidden" name="second" value={second.id} />
            <h3 className="mb-4 font-semibold">{t(`pairReason.${reason as "link"}`)}</h3>
            <div className="grid grid-cols-2 gap-5 sm:gap-10"><PairSide product={first} /><PairSide product={second} /></div>
            <SubmitButton name="keep" value="both" variant="quiet" className="mt-3">{t("keepBoth")}</SubmitButton>
          </form>
        </li>
      ))}
    </ul>
  );
}
