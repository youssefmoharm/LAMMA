import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { LegalPage } from "@/features/legal/legal-page";
import { fixLocale } from "@/i18n/static-locale";
import { describePublicPage } from "@/lib/public-page";

export async function generateMetadata({ params }: PageProps<"/[locale]/privacy">): Promise<Metadata> {
  const locale = await fixLocale(params);
  const t = await getTranslations("legal.privacy");
  const title = t("title");
  return { title, ...describePublicPage({ locale, path: "/privacy", title, description: t("intro") }) };
}

const sections = ["collect", "use", "others", "companies", "stores", "cookies", "where", "keep", "rights", "protect", "young", "changes"] as const;
/** Change this whenever what the text says changes. */
const updated = new Date("2027-01-01T12:00:00Z");

export default async function PrivacyPage({ params }: PageProps<"/[locale]/privacy">) {
  const locale = await fixLocale(params);
  const t = await getTranslations("legal.privacy");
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
