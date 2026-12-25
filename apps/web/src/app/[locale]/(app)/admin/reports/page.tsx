import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/page-header";
import { SubmitButton } from "@/components/submit-button";
import { resolveReport } from "@/features/admin/actions";
import { getReports, requireStaff } from "@/features/admin/data";
import { Table } from "@/features/admin/table";
import { Link } from "@/i18n/navigation";
import { formatDate } from "@/lib/format";

export default async function AdminReportsPage() {
  await requireStaff();
  const [locale, t, tReport, reports] = await Promise.all([getLocale(), getTranslations("admin"), getTranslations("report"), getReports()]);
  return (
    <div className="page">
      <PageHeader title={t("reports")} intro={t("reportsIntro")} />
      {reports.length ? (
        <Table label={t("reports")} head={[t("reported"), t("reason"), t("details"), t("date"), t("actions")]}>
          {reports.map((report) => (
            <tr key={report.id}>
              <td className="max-w-64 font-semibold">
                <Link href={`/admin/${report.kind === "brand" ? "brands" : "products"}/${report.target_id}`} className="inline-flex min-h-11 items-center text-brand underline-offset-4 hover:underline"><bdi>{report.target_name}</bdi></Link>
              </td>
              <td>{tReport(report.reason as "other")}</td>
              <td className="max-w-80 whitespace-pre-line [overflow-wrap:anywhere]"><bdi>{report.details}</bdi></td>
              <td className="whitespace-nowrap">{formatDate(report.created_at, locale)}</td>
              <td>
                <form action={resolveReport}>
                  <input type="hidden" name="id" value={report.id} />
                  <SubmitButton variant="quiet" aria-label={t("closeReport", { name: report.target_name ?? "" })}>{t("close")}</SubmitButton>
                </form>
              </td>
            </tr>
          ))}
        </Table>
      ) : (
        <p className="border-y border-line py-10 text-text-muted">{t("noReports")}</p>
      )}
    </div>
  );
}
