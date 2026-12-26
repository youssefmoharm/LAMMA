import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { z } from "zod";
import { PageHeader } from "@/components/page-header";
import { getAdminBrand, getCountryOptions, requireStaff } from "@/features/admin/data";
import { BrandForm } from "@/features/admin/forms";
import { getCategories } from "@/features/catalogue";

export default async function EditBrandPage({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff();
  const [{ id }, locale, t] = await Promise.all([params, getLocale(), getTranslations("admin")]);
  if (!z.uuid().safeParse(id).success) notFound();
  const [brand, categories, countries] = await Promise.all([getAdminBrand(id), getCategories(locale), getCountryOptions(locale)]);
  if (!brand) notFound();
  return (
    <div className="page">
      <PageHeader title={t("editBrand")} intro={brand.name} />
      <BrandForm
        categories={categories}
        countries={countries}
        brand={{
          id,
          name: brand.name,
          nameAr: brand.name_ar ?? "",
          slug: brand.slug,
          websiteUrl: brand.website_url ?? "",
          descriptionEn: brand.description_en ?? "",
          descriptionAr: brand.description_ar ?? "",
          origin: brand.origin_country_code ?? "",
          status: brand.status,
          verified: brand.verification === "verified",
          featured: brand.is_featured,
          listed: brand.listing === "public",
          hasLogo: brand.logo_id !== null,
          categoryIds: brand.categories.map((link) => link.category_id),
        }}
      />
    </div>
  );
}
