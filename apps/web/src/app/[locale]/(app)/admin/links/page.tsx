import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/page-header";
import { getFailedLinks, requireStaff } from "@/features/admin/data";
import { Table } from "@/features/admin/table";
import { formatDate, formatNumber } from "@/lib/format";

export default async function AdminLinksPage() {
  await requireStaff();
  const [locale, t, links] = await Promise.all([getLocale(), getTranslations("admin"), getFailedLinks()]);
  return (
    <div className="page">
      <PageHeader title={t("links")} intro={t("linksIntro")} />
      {links.length ? (
        <Table label={t("links")} head={[t("site"), t("reason"), t("attempts"), t("lastSeen")]}>
          {links.map((link) => (
            <tr key={`${link.domain} ${link.reason}`}>
              <td className="font-semibold"><bdi dir="ltr">{link.domain}</bdi></td>
              <td>{t(`gap.${link.reason as "blocked"}`)}</td>
              <td className="tabular-nums">{formatNumber(link.attempts, locale)}</td>
              <td className="whitespace-nowrap">{formatDate(link.last_at, locale)}</td>
            </tr>
          ))}
        </Table>
      ) : (
        <p className="border-y border-line py-10 text-text-muted">{t("noLinks")}</p>
      )}
    </div>
  );
}
