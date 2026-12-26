import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/page-header";
import { getCountryOptions, requireStaff } from "@/features/admin/data";
import { BrandForm } from "@/features/admin/forms";
import { getCategories } from "@/features/catalogue";

const blank = {
  id: "", name: "", nameAr: "", slug: "", websiteUrl: "", descriptionEn: "", descriptionAr: "", origin: "EG",
  status: "pending", verified: false, featured: false, listed: true, hasLogo: false, categoryIds: [],
};

export default async function NewBrandPage() {
  await requireStaff();
  const [locale, t] = await Promise.all([getLocale(), getTranslations("admin")]);
  const [categories, countries] = await Promise.all([getCategories(locale), getCountryOptions(locale)]);
  return (
    <div className="page">
      <PageHeader title={t("newBrand")} />
      <BrandForm brand={blank} categories={categories} countries={countries} />
    </div>
  );
}
