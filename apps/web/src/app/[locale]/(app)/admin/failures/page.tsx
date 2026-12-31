import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/page-header";
import { getFailures, requireStaff } from "@/features/admin/data";
import { Table } from "@/features/admin/table";
import type { Place } from "@/lib/failures/describe";
import { formatDate, formatNumber } from "@/lib/format";

export default async function AdminFailuresPage() {
  await requireStaff();
  const [locale, t, failures] = await Promise.all([getLocale(), getTranslations("admin"), getFailures()]);
  return (
    <div className="page">
      <PageHeader title={t("failures")} intro={t("failuresIntro")} />
      {failures.length ? (
        <Table label={t("failures")} head={[t("what"), t("where"), t("times"), t("lastSeen")]}>
          {failures.map(({ place, route, message, times, last_at }) => (
            <tr key={`${place} ${route} ${message}`}>
              <td className="max-w-md break-words"><bdi dir="ltr">{message}</bdi></td>
              <td>
                {t(`failurePlace.${place as Place}`)}
                {route && <bdi dir="ltr" className="block text-sm break-all text-text-muted">{route}</bdi>}
              </td>
              <td className="tabular-nums">{formatNumber(times, locale)}</td>
              <td className="whitespace-nowrap">{formatDate(last_at, locale)}</td>
            </tr>
          ))}
        </Table>
      ) : (
        <p className="border-y border-line py-10 text-text-muted">{t("noFailures")}</p>
      )}
    </div>
  );
}
