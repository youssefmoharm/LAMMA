import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { z } from "zod";
import { PageHeader } from "@/components/page-header";
import { getAdminProduct, getBrandOptions, requireStaff } from "@/features/admin/data";
import { ProductForm } from "@/features/admin/forms";
import { getCategories } from "@/features/catalogue";
import { formatDate } from "@/lib/format";

export default async function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff();
  const [{ id }, locale, t] = await Promise.all([params, getLocale(), getTranslations("admin")]);
  if (!z.uuid().safeParse(id).success) notFound();
  const [product, categories, brands] = await Promise.all([getAdminProduct(id), getCategories(locale), getBrandOptions()]);
  if (!product) notFound();
  return (
    <div className="page">
      <PageHeader title={t("editProduct")} intro={product.title ?? undefined} />
      <ProductForm
        categories={categories}
        brands={brands}
        lastChecked={product.last_verified_at ? t("lastChecked", { date: formatDate(product.last_verified_at, locale) }) : t("neverChecked")}
        product={{
          id,
          url: product.product_url,
          title: product.title ?? "",
          description: product.description ?? "",
          brandId: product.brand_id ?? "",
          merchantName: product.merchants.name,
          price: product.price?.toString() ?? "",
          originalPrice: product.original_price?.toString() ?? "",
          currency: product.currency_code ?? "EGP",
          availability: product.availability,
          images: product.product_images.map((image) => image.url).join("\n"),
          releasedOn: product.released_at?.slice(0, 10) ?? "",
          status: product.status,
          featured: product.is_featured,
          categoryIds: product.product_category_links.map((link) => link.category_id),
        }}
      />
    </div>
  );
}
