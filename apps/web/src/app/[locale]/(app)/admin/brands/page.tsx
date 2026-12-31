import { getTranslations } from "next-intl/server";
import { ButtonLink } from "@/components/button";
import { Notice } from "@/components/notice";
import { PageHeader } from "@/components/page-header";
import { getAdminBrands, requireStaff, rowLimit } from "@/features/admin/data";
import { StatusLabel, Table, TableFilters } from "@/features/admin/table";
import { Link } from "@/i18n/navigation";
import { readQuery, type RawQuery } from "@/lib/query";

export default async function AdminBrandsPage({ searchParams }: { searchParams: Promise<RawQuery> }) {
  await requireStaff();
  const query = readQuery(await searchParams, ["q", "status", "saved"]);
  const [t, brands] = await Promise.all([getTranslations("admin"), getAdminBrands(query)]);
  return (
    <div className="page">
      <PageHeader title={t("brands")}><ButtonLink href="/admin/brands/new">{t("newBrand")}</ButtonLink></PageHeader>
      {query.saved && <div className="mb-6"><Notice tone="success">{t("saved")}</Notice></div>}
      <TableFilters query={query} />
      {brands.length ? (
        <Table label={t("brands")} head={[t("name"), t("website"), t("status"), t("actions")]}>
          {brands.map((brand) => (
            <tr key={brand.id}>
              <td className="font-semibold"><bdi>{brand.name}</bdi></td>
              <td><bdi dir="ltr">{brand.website_domain}</bdi></td>
              <td>
                <StatusLabel status={brand.status} />
                {brand.status === "published" && brand.listing !== "public" && <span className="block text-sm text-text-muted">{t("followersOnly")}</span>}
                {brand.listing === "public" && brand.auto_listed_at && brand.verification !== "verified" && <span className="block text-sm text-text-muted">{t("autoListed")}</span>}
              </td>
              <td>
                <span className="flex gap-5">
                  <Link href={`/admin/brands/${brand.id}`} aria-label={`${t("edit")}: ${brand.name}`} className="inline-flex min-h-11 items-center font-semibold text-brand underline-offset-4 hover:underline">{t("edit")}</Link>
                  {brand.status === "published" && <Link href={`/brand/${brand.slug}`} aria-label={`${t("view")}: ${brand.name}`} className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">{t("view")}</Link>}
                </span>
              </td>
            </tr>
          ))}
        </Table>
      ) : (
        <p className="border-y border-line py-10 text-text-muted">{t(query.q || query.status ? "noMatch" : "none")}</p>
      )}
      {brands.length === rowLimit && <p className="mt-4 text-sm text-text-muted">{t("truncated", { count: String(rowLimit) })}</p>}
    </div>
  );
}
