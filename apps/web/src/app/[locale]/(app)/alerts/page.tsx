import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { ButtonLink } from "@/components/button";
import { EmptyState } from "@/components/empty-state";
import { Notice } from "@/components/notice";
import { PageHeader } from "@/components/page-header";
import { AlertRow } from "@/features/alerts/alert-row";
import { getAlerts, wantsPriceAlerts } from "@/features/alerts/data";
import { MarkSeen } from "@/features/alerts/mark-seen";
import { Link } from "@/i18n/navigation";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("alerts");
  return { title: t("title") };
}

export default async function AlertsPage() {
  const [locale, t] = await Promise.all([getLocale(), getTranslations("alerts")]);
  const [alerts, wanted] = await Promise.all([getAlerts(locale), wantsPriceAlerts()]);
  return (
    <div className="page">
      <PageHeader title={t("title")} intro={alerts.length ? t("intro") : undefined} />
      <MarkSeen ids={alerts.filter((alert) => alert.isNew).map((alert) => alert.id)} />
      {!wanted && (
        <div className="mb-8">
          <Notice tone="neutral">
            {t("off")}{" "}
            <Link href="/settings" className="inline-flex min-h-11 items-center underline underline-offset-4">{t("turnOn")}</Link>
          </Notice>
        </div>
      )}
      {alerts.length ? (
        <ul className="max-w-3xl divide-y divide-line border-y border-line">
          {alerts.map((alert) => <li key={alert.id}><AlertRow alert={alert} /></li>)}
        </ul>
      ) : (
        <EmptyState title={t("emptyTitle")} text={t("emptyText")}><ButtonLink href="/saved">{t("emptyAction")}</ButtonLink></EmptyState>
      )}
    </div>
  );
}
