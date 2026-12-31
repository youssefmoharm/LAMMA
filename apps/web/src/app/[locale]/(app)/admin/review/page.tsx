import { getLocale, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { PageHeader } from "@/components/page-header";
import { requireStaff } from "@/features/admin/data";
import { PriceList } from "@/features/admin/price-list";
import { getBrandQueue, getDuplicates, getOldPrices, reviewLimit } from "@/features/admin/review-data";
import { BrandQueue, PairList } from "@/features/admin/review-lists";
import { formatDate, formatPrice } from "@/lib/format";

/** Stores are asked while it loads, and again for each price. */
export const maxDuration = 30;

function Section({ title, intro, none, children }: { title: string; intro: string; none: string; children: ReactNode }) {
  return (
    <section className="mb-16">
      <h2 className="display text-title">{title}</h2>
      <p className="mt-2 mb-5 max-w-2xl text-text-muted">{intro}</p>
      {children || <p className="border-y border-line py-8 text-text-muted">{none}</p>}
    </section>
  );
}

export default async function AdminReviewPage() {
  await requireStaff();
  const [locale, t, brands, pairs, prices] = await Promise.all([getLocale(), getTranslations("admin"), getBrandQueue(), getDuplicates(), getOldPrices()]);
  return (
    <div className="page">
      <PageHeader title={t("review")} intro={t("reviewIntro")} />
      <Section title={t("brandsToCheck")} intro={t("brandsToCheckIntro")} none={t("noBrandsToCheck")}>
        {brands.length > 0 && <BrandQueue brands={brands} />}
      </Section>
      <Section title={t("duplicates")} intro={t("duplicatesIntro")} none={t("noDuplicates")}>
        {pairs.length > 0 && <PairList pairs={pairs} />}
      </Section>
      <Section title={t("oldPrices")} intro={t("oldPricesIntro")} none={t("noOldPrices")}>
        {prices.length > 0 && (
          <>
            <PriceList
              products={prices.map((product) => ({
                id: product.id,
                name: product.title ?? "",
                brand: product.brand,
                url: product.product_url,
                price: formatPrice(product.price ?? 0, product.currency_code ?? "EGP", locale),
                checked: t("lastChecked", { date: formatDate(product.last_verified_at ?? new Date(0), locale) }),
              }))}
            />
            {prices.length === reviewLimit && <p className="mt-4 text-sm text-text-muted">{t("morePrices", { count: String(reviewLimit) })}</p>}
          </>
        )}
      </Section>
    </div>
  );
}
