import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { LegalPage } from "@/features/legal/legal-page";
import { fixLocale } from "@/i18n/static-locale";
import { describePublicPage } from "@/lib/public-page";

export async function generateMetadata({ params }: PageProps<"/[locale]/terms">): Promise<Metadata> {
  const locale = await fixLocale(params);
  const t = await getTranslations("legal.terms");
  const title = t("title");
  return { title, ...describePublicPage({ locale, path: "/terms", title, description: t("intro") }) };
}

const sections = ["what", "shops", "account", "add", "brands", "limits", "end", "changes", "law"] as const;
/** Change this whenever what the text says changes. */
const updated = new Date("2026-12-31T12:00:00Z");

export default async function TermsPage({ params }: PageProps<"/[locale]/terms">) {
  const locale = await fixLocale(params);
  const t = await getTranslations("legal.terms");
  return (
    <LegalPage
      locale={locale}
      title={t("title")}
      intro={t("intro")}
      updated={updated}
      sections={sections.map((name) => ({ title: t(`${name}.title`), text: t(`${name}.text`) }))}
    />
  );
}
