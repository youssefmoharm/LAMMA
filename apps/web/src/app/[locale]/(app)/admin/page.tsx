import type { Locale } from "@lamma/core/locales";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/page-header";
import { getOverview, requireStaff } from "@/features/admin/data";
import { getReviewCounts } from "@/features/admin/review-data";
import { Link } from "@/i18n/navigation";
import { formatNumber } from "@/lib/format";

type Figure = { label: string; value: number; href?: { pathname: string; query?: Record<string, string> } };

function Figures({ title, figures, locale }: { title: string; figures: Figure[]; locale: Locale }) {
  return (
    <section className="mb-12">
      <h2 className="mb-3 text-section font-semibold">{title}</h2>
      <dl className="divide-y divide-line border-y border-line">
        {figures.map(({ label, value, href }) => (
          <div key={label} className="flex min-h-13 items-center justify-between gap-6">
            <dt>{href ? <Link href={href} className="inline-flex min-h-11 items-center underline decoration-line decoration-2 underline-offset-4 hover:decoration-brand">{label}</Link> : label}</dt>
            <dd className="text-lg font-semibold tabular-nums">{formatNumber(value, locale)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export default async function AdminOverviewPage() {
  await requireStaff();
  const [locale, t, counts, review] = await Promise.all([getLocale(), getTranslations("admin"), getOverview(), getReviewCounts()]);
  const list = (page: "brands" | "products", status: string) => ({ pathname: `/admin/${page}`, query: { status } });
  return (
    <div className="page">
      <PageHeader title={t("overview")} />
      <div className="grid gap-x-14 lg:grid-cols-2">
        <Figures
          title={t("catalogue")}
          locale={locale}
          figures={[
            { label: t("brandsToCheck"), value: review.brands, href: { pathname: "/admin/review" } },
            { label: t("duplicates"), value: review.duplicates, href: { pathname: "/admin/review" } },
            { label: t("staleProducts"), value: counts.stale_products, href: { pathname: "/admin/review" } },
            { label: t("pendingProducts"), value: counts.pending_products, href: list("products", "pending") },
            { label: t("openReports"), value: counts.open_reports, href: { pathname: "/admin/reports" } },
            { label: t("failedLinks"), value: counts.failed_links, href: { pathname: "/admin/links" } },
            { label: t("publishedBrands"), value: counts.brands, href: list("brands", "published") },
            { label: t("publishedProducts"), value: counts.products, href: list("products", "published") },
          ]}
        />
        <Figures
          title={t("week")}
          locale={locale}
          figures={[
            { label: t("newAccounts"), value: counts.new_accounts },
            { label: t("linksAdded"), value: counts.links_added },
            { label: t("saves"), value: counts.saves },
            { label: t("storeVisits"), value: counts.store_visits },
          ]}
        />
      </div>
    </div>
  );
}
