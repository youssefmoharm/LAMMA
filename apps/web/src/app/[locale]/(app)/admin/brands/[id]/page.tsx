import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { z } from "zod";
import { PageHeader } from "@/components/page-header";
import { getAdminBrand, getCountryOptions, requireStaff } from "@/features/admin/data";
import { getBrandReviews } from "@/features/admin/review-data";
import { formatDate } from "@/lib/format";
import { BrandForm } from "@/features/admin/forms";
import { getCategories } from "@/features/catalogue";

export default async function EditBrandPage({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff();
  const [{ id }, locale, t] = await Promise.all([params, getLocale(), getTranslations("admin")]);
  if (!z.uuid().safeParse(id).success) notFound();
  const [brand, categories, countries, reviews] = await Promise.all([getAdminBrand(id), getCategories(locale), getCountryOptions(locale), getBrandReviews(id)]);
  if (!brand) notFound();
  return (
    <div className="page">
      <PageHeader title={t("editBrand")} intro={brand.name} />
      <section className="mb-10 max-w-2xl border-y border-line py-5">
        <h2 className="font-semibold">{t("history")}</h2>
        {reviews.length ? (
          <ul className="mt-2 space-y-1 text-[0.9375rem] text-text-muted">
            {reviews.map((review) => (
              <li key={review.reviewed_at.toISOString()}>
                {t("reviewLine", { decision: t(`decision.${review.decision as "verified"}`), date: formatDate(review.reviewed_at, locale), person: `\u2068${review.reviewer ?? t("someone")}\u2069` })}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-text-muted">{t(brand.verification === "verified" ? "historyMissing" : "historyNone")}</p>
        )}
      </section>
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
