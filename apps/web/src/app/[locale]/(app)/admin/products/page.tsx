import { getLocale, getTranslations } from "next-intl/server";
import { ButtonLink } from "@/components/button";
import { Notice } from "@/components/notice";
import { PageHeader } from "@/components/page-header";
import { getAdminProducts, requireStaff, rowLimit } from "@/features/admin/data";
import { StatusLabel, Table, TableFilters } from "@/features/admin/table";
import { Link } from "@/i18n/navigation";
import { formatDate, formatPrice } from "@/lib/format";
import { readQuery, type RawQuery } from "@/lib/query";

export default async function AdminProductsPage({ searchParams }: { searchParams: Promise<RawQuery> }) {
  await requireStaff();
  const query = readQuery(await searchParams, ["q", "status", "saved"]);
  const [locale, t, products] = await Promise.all([getLocale(), getTranslations("admin"), getAdminProducts(query)]);
  return (
    <div className="page">
      <PageHeader title={t("products")}><ButtonLink href="/admin/products/new">{t("newProduct")}</ButtonLink></PageHeader>
      {query.saved && <div className="mb-6"><Notice tone="success">{t("saved")}</Notice></div>}
      <TableFilters query={query} extra={[{ value: "stale", label: t("stale") }]} />
      {products.length ? (
        <Table label={t("products")} head={[t("productTitle"), t("brand"), t("price"), t("status"), t("actions")]}>
          {products.map((product) => (
            <tr key={product.id}>
              <td className="max-w-80 font-semibold">{product.title ? <bdi>{product.title}</bdi> : <bdi dir="ltr" className="block truncate font-normal">{product.canonical_url.replace("https://", "")}</bdi>}</td>
              <td><bdi>{product.brands?.name}</bdi></td>
              <td>
                {product.price !== null && product.currency_code && <bdi className="block tabular-nums">{formatPrice(product.price, product.currency_code, locale)}</bdi>}
                <span className="text-sm text-text-muted">{product.last_verified_at ? t("lastChecked", { date: formatDate(product.last_verified_at, locale) }) : t("neverChecked")}</span>
              </td>
              <td><StatusLabel status={product.status} /></td>
              <td>
                <span className="flex gap-5">
                  <Link href={`/admin/products/${product.id}`} aria-label={`${t("edit")}: ${product.title ?? product.canonical_url}`} className="inline-flex min-h-11 items-center font-semibold text-brand underline-offset-4 hover:underline">{t("edit")}</Link>
                  {product.status === "published" && <Link href={`/product/${product.id}`} aria-label={`${t("view")}: ${product.title}`} className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">{t("view")}</Link>}
                </span>
              </td>
            </tr>
          ))}
        </Table>
      ) : (
        <p className="border-y border-line py-10 text-text-muted">{t(query.q || query.status ? "noMatch" : "none")}</p>
      )}
      {products.length === rowLimit && <p className="mt-4 text-sm text-text-muted">{t("truncated", { count: String(rowLimit) })}</p>}
    </div>
  );
}
