import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Notice } from "@/components/notice";
import { PageHeader } from "@/components/page-header";
import { BrandOffer } from "@/features/adding/brand-offer";
import { getBrandNames, getBrandOfStore, getSubmission, getUnlistedStore, type Submission } from "@/features/adding/data";
import { BrandReviewForm, ReviewForm } from "@/features/adding/review-form";
import { getCategories, getCollections, getProduct } from "@/features/catalogue";
import { redirect } from "@/i18n/navigation";

// Pasting a photo link fetches it.
export const maxDuration = 30;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("review");
  return { title: t("title") };
}

export default async function ReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, locale] = await Promise.all([params, getLocale()]);
  const submission = await getSubmission(id);
  if (!submission) notFound();
  if (!submission.isRead) redirect({ href: submission.kind === "brand" ? "/add/brand" : { pathname: "/add", query: { link: submission.link } }, locale });
  return submission.kind === "brand" ? <BrandReview submission={submission} /> : <ProductReview submission={submission} />;
}

function Source({ submission, label }: { submission: Submission; label: string }) {
  return (
    <a href={submission.link} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-semibold text-brand underline decoration-line decoration-2 underline-offset-[6px] hover:decoration-brand">
      {label}
    </a>
  );
}

async function ProductReview({ submission }: { submission: Submission }) {
  const { found, details, store, gap } = submission;
  const locale = await getLocale();
  const [t, categories, collections, brands, ownBrand, product] = await Promise.all([
    getTranslations("review"),
    getCategories(locale),
    getCollections(),
    getBrandNames(),
    getBrandOfStore(store),
    submission.productId ? getProduct(locale, submission.productId) : null,
  ]);
  // Staff have checked it since, so there is nothing left to correct here.
  if (product?.isPublished) redirect({ href: `/product/${product.id}`, locale });
  // A page of many products, most often.
  const newStore = !details && gap === "not_product" ? await getUnlistedStore(submission.link) : null;
  const images = found.images ?? [];
  const chosen = details ? images.indexOf(details.image_url ?? "") : images.length ? 0 : -1;
  return (
    <div className="page">
      <PageHeader title={t(details ? "editTitle" : "title")}>
        <Source submission={submission} label={t("open")} />
      </PageHeader>
      {!details && (
        <div className="mb-10 max-w-3xl">
          <Notice tone="neutral">{t(`gap.${gap ?? "none"}`, { store: `\u2068${store}\u2069` })}</Notice>
          {newStore && <div className="mt-6"><BrandOffer store={newStore} /></div>}
        </div>
      )}
      <ReviewForm
        id={submission.id}
        isEdit={details !== null}
        photoCount={images.length}
        brands={brands}
        categories={categories.map(({ id, name }) => ({ value: id, label: name }))}
        collections={collections.map(({ id, name }) => ({ value: id, label: name }))}
        fields={{
          title: details?.title ?? found.title ?? "",
          brand: details ? details.brand_name ?? "" : found.brand ?? ownBrand ?? "",
          price: (details ? details.price : found.price)?.toString() ?? "",
          currency: (details ? details.currency_code : found.currency) ?? "EGP",
          categoryId: details?.category_id ?? "",
          photo: chosen < 0 ? "" : String(chosen),
        }}
      />
    </div>
  );
}

async function BrandReview({ submission }: { submission: Submission }) {
  const t = await getTranslations("review");
  const { found, store } = submission;
  // "Nile | Official Store" names the brand first.
  const name = found.siteName ?? found.title?.split(/\s+[|–—·-]\s+/)[0] ?? "";
  // A site that refuses LAMMA still has a name in its address, which the shopper can correct.
  const guess = store.split(".").slice(0, -1).filter((part) => !/^(?:com?|net|org)$/.test(part)).at(-1) ?? "";
  return (
    <div className="page">
      <PageHeader title={t("brandTitle")} intro={t(name ? "brandFound" : "brandNotFound", { store: `\u2068${store}\u2069` })}>
        <Source submission={submission} label={t("openSite")} />
      </PageHeader>
      <BrandReviewForm id={submission.id} name={name || guess} />
    </div>
  );
}
