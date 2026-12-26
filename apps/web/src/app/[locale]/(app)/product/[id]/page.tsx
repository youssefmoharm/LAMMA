import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { cache } from "react";
import { z } from "zod";
import { Notice } from "@/components/notice";
import { SectionHeading } from "@/components/section-heading";
import { BrandOffer } from "@/features/adding/brand-offer";
import { getUnlistedStore } from "@/features/adding/data";
import { getProduct, searchProducts } from "@/features/catalogue";
import { CollectButton } from "@/features/library/collect-button";
import { Gallery } from "@/features/products/gallery";
import { PriceTag } from "@/features/products/price";
import { RecordView, StoreLink } from "@/features/products/product-events";
import { ProductGrid } from "@/features/products/product-grid";
import { SaveButton } from "@/features/products/save-button";
import { ReportButton } from "@/features/reports/report-button";
import { Link } from "@/i18n/navigation";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ from?: string }> };

const loadProduct = cache(async (id: string) =>
  z.uuid().safeParse(id).success ? getProduct(await getLocale(), id) : null,
);

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const product = await loadProduct((await params).id);
  return { title: product?.title };
}

export default async function ProductPage({ params, searchParams }: Props) {
  const [{ id }, { from }, locale, t] = await Promise.all([params, searchParams, getLocale(), getTranslations("productPage")]);
  const product = await loadProduct(id);
  if (!product) notFound();
  const others = product.brand?.slug
    ? (await searchProducts(locale, { p_brand: product.brand.slug, p_sort: "newest" }, 5)).items.filter((item) => item.id !== id).slice(0, 4)
    : [];
  const newStore = product.submissionId ? await getUnlistedStore(product.url) : null;

  return (
    <div className="page pt-6 sm:pt-10">
      <RecordView productId={id} />
      {(from === "added" || from === "known") && (
        <div className="mb-6"><Notice tone="success">{t(from === "added" ? "added" : product.isPublished ? "known" : "knownOwn")}</Notice></div>
      )}
      <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-[7fr_5fr] lg:gap-16">
        <Gallery photos={product.photos} title={product.title} />
        <div className="md:sticky md:top-24 md:self-start">
          {product.brand && !product.brand.slug && <p className="font-semibold"><bdi>{product.brand.name}</bdi></p>}
          {product.brand?.slug && (
            <Link href={`/brand/${product.brand.slug}`} className="inline-flex min-h-11 items-center font-semibold text-brand hover:underline hover:underline-offset-4">
              <bdi>{product.brand.name}</bdi>
            </Link>
          )}
          <h1 className="display text-title [overflow-wrap:anywhere]"><bdi>{product.title}</bdi></h1>
          {product.isNew && <p className="mt-3 font-semibold text-brand">{t("new")}</p>}
          <div className="mt-5"><PriceTag price={product.price} size="page" /></div>
          <dl className="mt-6 divide-y divide-line border-y border-line">
            <div className="flex justify-between gap-6 py-3">
              <dt className="text-text-muted">{t("availability")}</dt>
              <dd className="text-end font-medium">{t(product.isListed ? product.availability : "unlisted")}</dd>
            </div>
            <div className="flex justify-between gap-6 py-3">
              <dt className="text-text-muted">{t("store")}</dt>
              <dd className="min-w-0 text-end font-medium [overflow-wrap:anywhere]"><bdi>{product.merchant}</bdi></dd>
            </div>
            {product.categories.length > 0 && (
              <div className="flex justify-between gap-6 py-3">
                <dt className="text-text-muted">{t("category")}</dt>
                <dd className="flex flex-wrap justify-end gap-x-4 text-end font-medium">
                  {product.categories.map((category) => (
                    <Link key={category.id} href={{ pathname: "/discover", query: { category: category.slug } }} className="underline decoration-line decoration-2 underline-offset-4 hover:decoration-brand">
                      {category.name}
                    </Link>
                  ))}
                </dd>
              </div>
            )}
          </dl>
          <div className="mt-6 space-y-3">
            <StoreLink productId={id} url={product.url}>{t("visit")}</StoreLink>
            <p className="text-sm text-text-muted">{t.rich("leaving", { store: () => <bdi dir="ltr" className="font-semibold">{product.store}</bdi> })}</p>
            <div className="flex flex-wrap gap-3 pt-2">
              <SaveButton product={product} labelled />
              <CollectButton product={{ id, title: product.title }} />
            </div>
          </div>
          {!product.isPublished && product.submissionId && (
            <div className="mt-8 border-s-2 border-line ps-4">
              <p className="text-text-muted">{t("personal")}</p>
              <Link href={`/add/${product.submissionId}`} className="inline-flex min-h-11 items-center font-semibold text-brand underline decoration-line decoration-2 underline-offset-[6px] hover:decoration-brand">{t("correct")}</Link>
            </div>
          )}
          {newStore && <div className="mt-8"><BrandOffer store={newStore} /></div>}
          {product.description && (
            <section className="mt-10">
              <h2 className="text-section font-semibold">{t("description")}</h2>
              <p dir="auto" className="mt-2 whitespace-pre-line [overflow-wrap:anywhere]">{product.description}</p>
            </section>
          )}
          {product.isPublished && <div className="mt-8"><ReportButton kind="product" id={id} /></div>}
        </div>
      </div>
      {others.length > 0 && product.brand?.slug && (
        <section className="mt-20">
          <SectionHeading title={t("moreFrom", { brand: `\u2068${product.brand.name}\u2069` })} href={`/brand/${product.brand.slug}`} action={t("seeBrand")} />
          <ProductGrid products={others} />
        </section>
      )}
    </div>
  );
}
