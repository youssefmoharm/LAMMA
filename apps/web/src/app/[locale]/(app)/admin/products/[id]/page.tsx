import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Notice } from "@/components/notice";
import { PageHeader } from "@/components/page-header";
import { getAdminProduct, getBrandOptions, getSuggestions, requireStaff } from "@/features/admin/data";
import { ProductForm } from "@/features/admin/forms";
import { getCategories } from "@/features/catalogue";
import { formatDate, formatPrice } from "@/lib/format";

export default async function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff();
  const [{ id }, locale, t] = await Promise.all([params, getLocale(), getTranslations("admin")]);
  if (!z.uuid().safeParse(id).success) notFound();
  const [product, categories, brands] = await Promise.all([getAdminProduct(id), getCategories(locale), getBrandOptions()]);
  if (!product) notFound();
  const [sent = null, ...others] = product.title === null ? await getSuggestions(id) : [];
  const photos = sent ? [...new Set([sent.image_url, ...(sent.images ?? [])].flatMap((url) => url ?? []))].slice(0, 10) : product.images.map((image) => image.url);
  return (
    <div className="page">
      <PageHeader title={t("editProduct")} intro={product.title ?? undefined} />
      {sent && (
        <div className="mb-8 max-w-2xl space-y-3">
          <Notice tone="neutral">{t("suggested", { brand: `\u2068${sent.brand_name ?? "-"}\u2069` })}</Notice>
          <a href={product.product_url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-semibold text-brand underline decoration-line decoration-2 underline-offset-[6px] hover:decoration-brand">{t("openStore")}</a>
          {others.length > 0 && (
            <div className="text-[0.9375rem] text-text-muted">
              <p>{t("otherSuggestions")}</p>
              <ul className="mt-1 list-disc space-y-1 ps-5">
                {others.map((other, index) => (
                  <li key={index}>
                    <bdi>{[other.title, other.brand_name, other.price && other.currency_code && formatPrice(other.price, other.currency_code, locale)].filter(Boolean).join(" · ")}</bdi>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
      <ProductForm
        categories={categories}
        brands={brands}
        lastChecked={product.last_verified_at ? t("lastChecked", { date: formatDate(product.last_verified_at, locale) }) : t("neverChecked")}
        product={{
          id,
          url: product.product_url,
          title: product.title ?? sent?.title ?? "",
          description: product.description ?? sent?.description ?? "",
          brandId: product.brand_id ?? sent?.brand_id ?? "",
          merchantName: product.merchant,
          price: (product.price ?? sent?.price)?.toString() ?? "",
          originalPrice: product.original_price?.toString() ?? "",
          currency: product.currency_code ?? sent?.currency_code ?? "EGP",
          availability: product.availability,
          images: photos.join("\n"),
          releasedOn: product.released_at?.toISOString().slice(0, 10) ?? "",
          status: product.status,
          featured: product.is_featured,
          categoryIds: sent?.category_id ? [sent.category_id] : product.categories.map((link) => link.category_id),
        }}
      />
    </div>
  );
}
