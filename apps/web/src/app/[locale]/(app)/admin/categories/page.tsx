import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/page-header";
import { getAdminCategories, requireStaff } from "@/features/admin/data";
import { CategoryButton } from "@/features/admin/forms";
import { Table } from "@/features/admin/table";

export default async function AdminCategoriesPage() {
  await requireStaff();
  const [t, categories] = await Promise.all([getTranslations("admin"), getAdminCategories()]);
  return (
    <div className="page">
      <PageHeader title={t("categories")}><CategoryButton /></PageHeader>
      <Table label={t("categories")} head={[t("nameEn"), t("nameAr"), t("slug"), t("sortOrder"), t("actions")]}>
        {categories.map((category) => (
          <tr key={category.id}>
            <td className="font-semibold"><bdi lang="en">{category.name_en}</bdi></td>
            <td className="font-semibold"><bdi lang="ar">{category.name_ar}</bdi></td>
            <td><bdi dir="ltr">{category.slug}</bdi></td>
            <td className="tabular-nums">{category.sort_order}</td>
            <td>
              <CategoryButton
                category={{
                  id: category.id,
                  slug: category.slug,
                  nameEn: category.name_en,
                  nameAr: category.name_ar,
                  sortOrder: String(category.sort_order),
                  isInterest: category.is_interest,
                }}
              />
            </td>
          </tr>
        ))}
      </Table>
    </div>
  );
}
