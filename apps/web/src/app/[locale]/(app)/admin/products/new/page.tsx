import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/page-header";
import { getBrandOptions, requireStaff } from "@/features/admin/data";
import { ProductForm } from "@/features/admin/forms";
import { getCategories } from "@/features/catalogue";

const blank = {
  id: "", url: "", title: "", description: "", brandId: "", merchantName: "", price: "", originalPrice: "",
  currency: "EGP", availability: "unknown", images: "", releasedOn: "", status: "pending", featured: false, categoryIds: [],
};

export default async function NewProductPage() {
  await requireStaff();
  const [locale, t] = await Promise.all([getLocale(), getTranslations("admin")]);
  const [categories, brands] = await Promise.all([getCategories(locale), getBrandOptions()]);
  return (
    <div className="page">
      <PageHeader title={t("newProduct")} />
      <ProductForm product={blank} categories={categories} brands={brands} lastChecked={t("neverChecked")} />
    </div>
  );
}
